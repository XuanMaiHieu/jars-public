import { TRANSACTION_SYNC_COLUMNS } from "@jars/db";
import { describe, expect, it } from "vitest";
import { NOTE_MAX_LENGTH } from "../domain/schemas";
import type { TransactionRecord } from "./reconcile";
import {
  decodeCategoryRow,
  decodeCategoryTab,
  decodeTransactionRow,
  decodeTransactionTab,
  encodeTransactionRow,
} from "./row-codec";

const CID = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";
const TID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const BASE_TXN: TransactionRecord = {
  id: TID,
  occurredAt: "2026-11-14T08:56:00+07:00",
  categoryId: CID,
  amount: 28000,
  note: null,
  updatedAt: "2026-11-14T01:56:00.123Z",
  deletedAt: null,
  origin: "android",
};

const CATEGORY_META = { name: "Ăn uống", type: "expense" as const };

function txnRow(over: Partial<Record<string, unknown>> = {}): unknown[] {
  const base: Record<string, unknown> = {
    id: TID,
    category_id: CID,
    occurred_at: "2026-11-14T08:56:00+07:00",
    amount: 28000,
    updated_at: "2026-11-14T01:56:00.123Z",
    deleted_at: "",
    origin: "android",
    note: "",
    ...over,
  };
  return [
    "14/11/2026 08:56",
    "Ăn uống",
    base.note,
    -28000,
    ...TRANSACTION_SYNC_COLUMNS.map((c) => base[c]),
  ];
}

describe("note edge cases (encode/decode)", () => {
  it("preserves a 500-char note verbatim on round-trip", () => {
    const longNote = "a".repeat(NOTE_MAX_LENGTH);
    const encoded = encodeTransactionRow(
      { ...BASE_TXN, note: longNote },
      CATEGORY_META,
    );
    const decoded = decodeTransactionRow(encoded);
    expect(decoded).toEqual({
      kind: "ok",
      record: { ...BASE_TXN, note: longNote },
    });
    if (decoded.kind === "ok") {
      expect(decoded.record.note?.length).toBe(NOTE_MAX_LENGTH);
    }
  });

  it("preserves emoji (😀🍜) and counts UTF-16 code units against the 500-char limit", () => {
    const emojiNote = "Ăn trưa 😀🍜 ngon quá";
    const encoded = encodeTransactionRow(
      { ...BASE_TXN, note: emojiNote },
      CATEGORY_META,
    );
    expect(decodeTransactionRow(encoded)).toEqual({
      kind: "ok",
      record: { ...BASE_TXN, note: emojiNote },
    });

    // "😀" occupies 2 UTF-16 code units: 498 + 2 = 500 is valid, 499 + 2 = 501 is malformed.
    const exactBoundary = `${"a".repeat(498)}😀`;
    expect(exactBoundary.length).toBe(500);
    expect(
      decodeTransactionRow(
        encodeTransactionRow(
          { ...BASE_TXN, note: exactBoundary },
          CATEGORY_META,
        ),
      ),
    ).toEqual({
      kind: "ok",
      record: { ...BASE_TXN, note: exactBoundary },
    });

    const overBoundary = `${"a".repeat(499)}😀`;
    expect(overBoundary.length).toBe(501);
    expect(decodeTransactionRow(txnRow({ note: overBoundary }))).toMatchObject({
      kind: "malformed",
      id: TID,
    });
  });

  it("preserves internal newlines (\\n) while trimming leading/trailing whitespace", () => {
    const multiline = "Cơm tấm sườn bì\nTrà đá\n\nTip 5k";
    const encoded = encodeTransactionRow(
      { ...BASE_TXN, note: multiline },
      CATEGORY_META,
    );
    expect(decodeTransactionRow(encoded)).toEqual({
      kind: "ok",
      record: { ...BASE_TXN, note: multiline },
    });

    // Leading/trailing newlines are stripped by trim(); newline-only becomes null.
    expect(
      decodeTransactionRow(txnRow({ note: "\nDòng 1\nDòng 2\n" })),
    ).toMatchObject({
      kind: "ok",
      record: { note: "Dòng 1\nDòng 2" },
    });
    expect(decodeTransactionRow(txnRow({ note: "\n  \n" }))).toMatchObject({
      kind: "ok",
      record: { note: null },
    });
  });

  it("keeps Vietnamese note normalization form as-is (does NOT NFC-normalize, unlike category names)", () => {
    const sample = "Cà phê sữa đá tiếng Việt";
    const nfc = sample.normalize("NFC");
    const nfd = sample.normalize("NFD");
    expect(nfd).not.toBe(nfc);

    const decodedNfc = decodeTransactionRow(
      encodeTransactionRow({ ...BASE_TXN, note: nfc }, CATEGORY_META),
    );
    const decodedNfd = decodeTransactionRow(
      encodeTransactionRow({ ...BASE_TXN, note: nfd }, CATEGORY_META),
    );

    expect(decodedNfc).toEqual({
      kind: "ok",
      record: { ...BASE_TXN, note: nfc },
    });
    expect(decodedNfd).toEqual({
      kind: "ok",
      record: { ...BASE_TXN, note: nfd },
    });
    if (decodedNfc.kind === "ok" && decodedNfd.kind === "ok") {
      expect(decodedNfd.record.note).not.toBe(decodedNfc.record.note);
    }

    // Because note is not NFC-folded before checking length, NFD code units count toward 500.
    const nfd250 = "á".normalize("NFD").repeat(250);
    expect(nfd250.length).toBe(500);
    expect(decodeTransactionRow(txnRow({ note: nfd250 }))).toMatchObject({
      kind: "ok",
      record: { note: nfd250 },
    });
    const nfd251 = "á".normalize("NFD").repeat(251);
    expect(nfd251.length).toBe(502);
    expect(decodeTransactionRow(txnRow({ note: nfd251 }))).toMatchObject({
      kind: "malformed",
      id: TID,
    });
  });
});

describe("amount parsing edge cases (locks current behavior)", () => {
  it.each<[string, unknown, number]>([
    ["JS positive safe integer", 28000, 28000],
    ["JS float with .0 (equal to integer in JS)", 28000.0, 28000],
    ["plain digit string", "28000", 28000],
    ["plus-prefixed digit string", "+28000", 28000],
    [
      "Number.MAX_SAFE_INTEGER as JS number",
      Number.MAX_SAFE_INTEGER,
      Number.MAX_SAFE_INTEGER,
    ],
    [
      "Number.MAX_SAFE_INTEGER as string",
      String(Number.MAX_SAFE_INTEGER),
      Number.MAX_SAFE_INTEGER,
    ],
  ])("valid amount: %s → ok", (_label, rawAmount, expected) => {
    const decoded = decodeTransactionRow(txnRow({ amount: rawAmount }));
    expect(decoded).toEqual({
      kind: "ok",
      record: { ...BASE_TXN, amount: expected },
    });
  });

  it.each<[string, unknown, string]>([
    ["decimal string '28000.0'", "28000.0", "not an integer"],
    ["thousands-separated string '28,000'", "28,000", "not an integer"],
    ["negative JS number", -28000, "must be > 0"],
    ["negative string", "-28000", "must be > 0"],
    ["zero JS number", 0, "must be > 0"],
    ["negative zero JS number", -0, "must be > 0"],
    ["zero string", "0", "must be > 0"],
    [
      "exceeds Number.MAX_SAFE_INTEGER (JS number)",
      Number.MAX_SAFE_INTEGER + 1,
      "not an integer",
    ],
    [
      "exceeds Number.MAX_SAFE_INTEGER (string)",
      "9007199254740992",
      "not an integer",
    ],
    ["Infinity", Number.POSITIVE_INFINITY, "not an integer"],
    ["NaN", Number.NaN, "not an integer"],
  ])("rejected amount: %s → malformed", (_label, rawAmount, errorSubstr) => {
    const decoded = decodeTransactionRow(txnRow({ amount: rawAmount }));
    expect(decoded).toMatchObject({ kind: "malformed", id: TID });
    if (decoded.kind === "malformed") {
      expect(decoded.error).toContain(errorSubstr);
    }
  });
});

describe("row shape classification (A–D hand-entered, blank, id-only)", () => {
  it("transaction row with only A–D display cells (4 cells or padded empty E–L) → malformed with id null", () => {
    const ragged = ["14/11/2026 08:56", "Ăn uống", "cafe", -28000];
    const padded = [...ragged, "", " ", "", "", "", "", "", ""];

    for (const cells of [ragged, padded]) {
      const decoded = decodeTransactionRow(cells);
      expect(decoded).toMatchObject({ kind: "malformed", id: null });
      if (decoded.kind === "malformed") {
        expect(decoded.error).toContain("machine columns E–L empty");
      }
    }
  });

  it("completely blank rows → blank and skipped by decodeTransactionTab / decodeCategoryTab", () => {
    const blanks: unknown[][] = [
      [],
      [""],
      [null, undefined, "  \t\n "],
      new Array(12).fill(""),
    ];
    for (const cells of blanks) {
      expect(decodeTransactionRow(cells)).toEqual({ kind: "blank" });
      expect(decodeCategoryRow(cells)).toEqual({ kind: "blank" });
    }

    const txnTab = decodeTransactionTab(blanks);
    expect(txnTab.rows).toEqual([]);
    expect(txnTab.malformed).toEqual([]);

    const catTab = decodeCategoryTab(blanks);
    expect(catTab.rows).toEqual([]);
    expect(catTab.malformed).toEqual([]);
  });

  it("row with only id → malformed (preserving readable machine id)", () => {
    // Category tab: col A is machine `id`.
    const catIdOnly = decodeCategoryRow([CID]);
    expect(catIdOnly).toMatchObject({ kind: "malformed", id: CID });
    if (catIdOnly.kind === "malformed") {
      expect(catIdOnly.error).toContain("name: empty");
    }

    // Transaction tab: machine `id` is col E (index 4).
    const txnMachineIdOnly = decodeTransactionRow(["", "", "", "", TID]);
    expect(txnMachineIdOnly).toMatchObject({ kind: "malformed", id: TID });
    if (txnMachineIdOnly.kind === "malformed") {
      expect(txnMachineIdOnly.error).toContain("category_id: empty");
    }

    // Transaction tab: UUID placed in col A with empty E–L is classified as A–D hand-entered.
    const txnDisplayOnly = decodeTransactionRow([TID]);
    expect(txnDisplayOnly).toMatchObject({ kind: "malformed", id: null });
  });

  it("decodeTransactionTab separates ok, blank (skipped), and A–D / id-only malformed with 1-based rowIndex", () => {
    const valid = encodeTransactionRow(BASE_TXN, CATEGORY_META);
    const tab = decodeTransactionTab([
      [],
      ["14/11/2026 08:56", "Cafe", "", -15000],
      valid,
      ["", "", "", "", TID],
    ]);

    expect(tab.rows).toEqual([{ rowIndex: 4, record: BASE_TXN }]);
    expect(tab.malformed).toHaveLength(2);
    expect(tab.malformed[0]).toMatchObject({
      table: "transactions",
      rowIndex: 3,
      id: null,
    });
    expect(tab.malformed[1]).toMatchObject({
      table: "transactions",
      rowIndex: 5,
      id: TID,
    });
  });
});
