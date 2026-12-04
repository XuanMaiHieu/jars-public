import { CATEGORY_SYNC_COLUMNS, TRANSACTION_SYNC_COLUMNS } from "@jars/db";
import { describe, expect, it } from "vitest";
import { CATEGORIES_TAB, TRANSACTIONS_TAB } from "../sheets/specs";
import type { CategoryRecord, TransactionRecord } from "./reconcile";
import {
  decodeCategoryRow,
  decodeCategoryTab,
  decodeTransactionRow,
  decodeTransactionTab,
  encodeCategoryRow,
  encodeTransactionRow,
  formatSheetDate,
} from "./row-codec";

const CID = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";
const TID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const CATEGORY: CategoryRecord = {
  id: CID,
  name: "Ăn uống",
  type: "expense",
  icon: "restaurant_2",
  color: "#A1B2C3",
  sortOrder: 3,
  updatedAt: "2026-11-14T01:56:00.123Z",
  deletedAt: null,
  origin: "web",
};

const TXN: TransactionRecord = {
  id: TID,
  occurredAt: "2026-11-14T08:56:00+07:00",
  categoryId: CID,
  amount: 28000,
  note: "cafe sữa",
  updatedAt: "2026-11-14T01:56:00.123Z",
  deletedAt: null,
  origin: "android",
};

/** Machine cells E–L of a transaction row, with display A–D in front. */
function txnRow(over: Partial<Record<string, unknown>> = {}): unknown[] {
  const base: Record<string, unknown> = {
    id: TID,
    category_id: CID,
    occurred_at: "2026-11-14T08:56:00+07:00",
    amount: 28000,
    updated_at: "2026-11-14T01:56:00.123Z",
    deleted_at: "",
    origin: "android",
    note: "cafe sữa",
    ...over,
  };
  return [
    "14/11/2026 08:56",
    "Ăn uống",
    "cafe sữa",
    -28000,
    ...TRANSACTION_SYNC_COLUMNS.map((c) => base[c]),
  ];
}

function catRow(over: Partial<Record<string, unknown>> = {}): unknown[] {
  const base: Record<string, unknown> = {
    id: CID,
    name: "Ăn uống",
    type: "expense",
    icon: "restaurant_2",
    color: "#A1B2C3",
    sort_order: 3,
    updated_at: "2026-11-14T01:56:00.123Z",
    deleted_at: "",
    origin: "web",
    ...over,
  };
  return CATEGORY_SYNC_COLUMNS.map((c) => base[c]);
}

describe("column layout matches sheets/specs (single source of truth)", () => {
  it("encoded transaction row has one cell per TRANSACTIONS_TAB header, machine cells at their header position", () => {
    const cells = encodeTransactionRow(TXN, {
      name: "Ăn uống",
      type: "expense",
    });
    expect(cells).toHaveLength(TRANSACTIONS_TAB.header.length);
    expect(cells[TRANSACTIONS_TAB.header.indexOf("id")]).toBe(TID);
    expect(cells[TRANSACTIONS_TAB.header.indexOf("category_id")]).toBe(CID);
    expect(cells[TRANSACTIONS_TAB.header.indexOf("note")]).toBe("cafe sữa");
    expect(cells[TRANSACTIONS_TAB.header.indexOf("Số tiền")]).toBe(-28000);
  });

  it("encoded category row has one cell per CATEGORIES_TAB header", () => {
    const cells = encodeCategoryRow(CATEGORY);
    expect(cells).toHaveLength(CATEGORIES_TAB.header.length);
    expect(cells[CATEGORIES_TAB.header.indexOf("sort_order")]).toBe(3);
    expect(cells[CATEGORIES_TAB.header.indexOf("origin")]).toBe("web");
  });

  it("decoder reads by the same layout (row built from header names)", () => {
    const byHeader: Record<string, unknown> = {
      id: TID,
      category_id: CID,
      occurred_at: TXN.occurredAt,
      amount: 28000,
      updated_at: TXN.updatedAt,
      origin: "android",
      note: "cafe sữa",
    };
    const cells = TRANSACTIONS_TAB.header.map((h) => byHeader[h] ?? "");
    expect(decodeTransactionRow(cells)).toEqual({ kind: "ok", record: TXN });
  });
});

describe("encode", () => {
  it("category row: sheet order, null → empty cell, numbers stay numbers", () => {
    expect(encodeCategoryRow({ ...CATEGORY, icon: null })).toEqual([
      CID,
      "Ăn uống",
      "expense",
      "",
      "#A1B2C3",
      3,
      "2026-11-14T01:56:00.123Z",
      "",
      "web",
    ]);
  });

  it("transaction row: display A–D (VN time, category name, signed amount)", () => {
    const cells = encodeTransactionRow(
      { ...TXN, occurredAt: "2026-11-13T17:30:00Z" },
      { name: "Ăn uống", type: "expense" },
    );
    expect(cells.slice(0, 4)).toEqual([
      "14/11/2026 00:30",
      "Ăn uống",
      "cafe sữa",
      -28000,
    ]);
    expect(cells).toHaveLength(12);
    expect(cells[7]).toBe(28000);
  });

  it("income is positive; unknown category → empty name, unsigned", () => {
    expect(
      encodeTransactionRow(TXN, { name: "Lương", type: "income" })[3],
    ).toBe(28000);
    const u = encodeTransactionRow({ ...TXN, note: null }, undefined);
    expect(u.slice(1, 4)).toEqual(["", "", 28000]);
    expect(u[11]).toBe("");
  });

  it("formatSheetDate is dd/MM/yyyy HH:mm in Vietnam time", () => {
    expect(formatSheetDate("2026-01-05T09:07:00+07:00")).toBe(
      "05/01/2026 09:07",
    );
  });
});

describe("decode round-trip", () => {
  it("category", () => {
    expect(decodeCategoryRow(encodeCategoryRow(CATEGORY))).toEqual({
      kind: "ok",
      record: CATEGORY,
    });
  });
  it("transaction", () => {
    expect(
      decodeTransactionRow(
        encodeTransactionRow(TXN, { name: "Ăn uống", type: "expense" }),
      ),
    ).toEqual({ kind: "ok", record: TXN });
  });
  it("deleted rows keep deleted_at", () => {
    const d = { ...TXN, deletedAt: "2026-11-14T02:00:00.000Z" };
    expect(decodeTransactionRow(encodeTransactionRow(d, undefined))).toEqual({
      kind: "ok",
      record: d,
    });
  });
});

describe("decode defensively", () => {
  it("ragged row: trailing empty deleted_at/origin… missing → null; note missing → null", () => {
    // Sheets drops trailing empties: here only up to origin (11 cells).
    const cells = txnRow().slice(0, 11);
    const d = decodeTransactionRow(cells);
    expect(d).toEqual({ kind: "ok", record: { ...TXN, note: null } });
  });

  it("ragged category row without deleted_at/origin → origin missing is malformed", () => {
    const d = decodeCategoryRow(catRow().slice(0, 7));
    expect(d).toMatchObject({ kind: "malformed", id: CID });
    if (d.kind === "malformed") expect(d.error).toContain("origin: empty");
  });

  it.each([
    ["[]", []],
    ["all empty strings", ["", "", "", ""]],
    ["whitespace", [" ", "  "]],
  ])("blank row (%s) → blank, not malformed", (_l, cells) => {
    expect(decodeTransactionRow(cells)).toEqual({ kind: "blank" });
    expect(decodeCategoryRow(cells)).toEqual({ kind: "blank" });
  });

  it("numbers may arrive as strings", () => {
    const d = decodeTransactionRow(txnRow({ amount: " 28000 " }));
    expect(d).toMatchObject({ kind: "ok", record: { amount: 28000 } });
    expect(decodeCategoryRow(catRow({ sort_order: "7" }))).toMatchObject({
      kind: "ok",
      record: { sortOrder: 7 },
    });
  });

  it("empty sort_order defaults to 0", () => {
    expect(decodeCategoryRow(catRow({ sort_order: "" }))).toMatchObject({
      kind: "ok",
      record: { sortOrder: 0 },
    });
  });

  it.each([
    ["text", "abc"],
    ["decimal", 1.5],
    ["decimal string", "28000.5"],
    ["zero", 0],
    ["negative", "-5"],
    ["thousands sep", "28,000"],
    ["empty", ""],
  ])("amount %s → malformed", (_l, amount) => {
    expect(decodeTransactionRow(txnRow({ amount }))).toMatchObject({
      kind: "malformed",
      id: TID,
    });
  });

  it("occurred_at in Z is normalized to +07:00", () => {
    const d = decodeTransactionRow(
      txnRow({ occurred_at: "2026-11-13T17:30:00.000Z" }),
    );
    expect(d).toMatchObject({
      kind: "ok",
      record: { occurredAt: "2026-11-14T00:30:00+07:00" },
    });
  });

  it("unparseable occurred_at → malformed", () => {
    expect(
      decodeTransactionRow(txnRow({ occurred_at: "08:56 14/11/26" })),
    ).toMatchObject({ kind: "malformed", id: TID });
  });

  it.each([
    ["bad id", { id: "abc" }, "abc"],
    ["bad category_id", { category_id: "abc" }, TID],
    ["bad updated_at", { updated_at: "hôm qua" }, TID],
    ["bad deleted_at", { deleted_at: "x" }, TID],
    ["bad origin", { origin: "ios" }, TID],
    ["note too long", { note: "a".repeat(501) }, TID],
  ])("transaction %s → malformed with readable id", (_l, over, expectedId) => {
    expect(decodeTransactionRow(txnRow(over))).toMatchObject({
      kind: "malformed",
      id: expectedId,
    });
  });

  it("missing id → malformed with id null", () => {
    expect(decodeTransactionRow(txnRow({ id: "" }))).toMatchObject({
      kind: "malformed",
      id: null,
    });
  });

  it("hand-entered row (A–D only) → malformed, id null", () => {
    expect(
      decodeTransactionRow(["14/11/2026 08:56", "Cafe", "", -28000]),
    ).toMatchObject({ kind: "malformed", id: null });
  });

  it.each([
    ["type", { type: "saving" }],
    ["icon", { icon: "Bad-Icon" }],
    ["color", { color: "red" }],
    ["empty name", { name: "  " }],
    ["long name", { name: "a".repeat(41) }],
    ["sort_order", { sort_order: "x" }],
    ["negative sort_order", { sort_order: -1 }],
  ])("category bad %s → malformed", (_l, over) => {
    expect(decodeCategoryRow(catRow(over))).toMatchObject({
      kind: "malformed",
      id: CID,
    });
  });

  it("category name is trimmed + NFC-normalized on pull", () => {
    const d = decodeCategoryRow(catRow({ name: ` ${"Ăn".normalize("NFD")} ` }));
    expect(d).toMatchObject({ kind: "ok", record: { name: "Ăn" } });
    if (d.kind === "ok") expect(d.record.name).toBe("Ăn".normalize("NFC"));
  });

  it("note is trimmed; whitespace-only note → null", () => {
    expect(decodeTransactionRow(txnRow({ note: "  x " }))).toMatchObject({
      record: { note: "x" },
    });
    expect(decodeTransactionRow(txnRow({ note: "   " }))).toMatchObject({
      record: { note: null },
    });
  });
});

describe("decode tabs", () => {
  it("rowIndex starts at 2; blank rows skipped; malformed reported", () => {
    const tab = decodeTransactionTab([txnRow(), [], txnRow({ amount: "x" })]);
    expect(tab.rows.map((r) => r.rowIndex)).toEqual([2]);
    expect(tab.malformed).toEqual([
      expect.objectContaining({ table: "transactions", rowIndex: 4, id: TID }),
    ]);
  });

  it("categories tab with custom first row", () => {
    const tab = decodeCategoryTab([catRow(), catRow({ type: "x" })], 10);
    expect(tab.rows).toEqual([{ rowIndex: 10, record: CATEGORY }]);
    expect(tab.malformed).toEqual([
      expect.objectContaining({ table: "categories", rowIndex: 11 }),
    ]);
  });
});
