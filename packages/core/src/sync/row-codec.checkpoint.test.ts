/** Codec of the `balance_checkpoints` tab (ADR 17): A–C display, D–J machine. */
import { CHECKPOINT_SYNC_COLUMNS } from "@jars/db";
import { describe, expect, it } from "vitest";
import { NOTE_MAX_LENGTH } from "../domain/schemas";
import { CHECKPOINTS_TAB } from "../sheets/specs";
import type { CheckpointRecord } from "./reconcile";
import {
  decodeCheckpointRow,
  decodeCheckpointTab,
  encodeCheckpointRow,
} from "./row-codec";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const BASE: CheckpointRecord = {
  id: ID,
  at: "2026-11-01T00:00:00+07:00",
  amount: 134_137_924,
  note: null,
  updatedAt: "2026-11-16T05:00:00.123Z",
  deletedAt: null,
  origin: "web",
};

function row(over: Partial<Record<string, unknown>> = {}): unknown[] {
  const base: Record<string, unknown> = {
    id: ID,
    at: "2026-11-01T00:00:00+07:00",
    amount: 134_137_924,
    updated_at: "2026-11-16T05:00:00.123Z",
    deleted_at: "",
    origin: "web",
    note: "",
    ...over,
  };
  return [
    "01/11/2026 00:00",
    134_137_924,
    "",
    ...CHECKPOINT_SYNC_COLUMNS.map((c) => base[c]),
  ];
}

const malformed = (cells: unknown[]) => {
  const d = decodeCheckpointRow(cells);
  if (d.kind !== "malformed") throw new Error(`expected malformed: ${d.kind}`);
  return d;
};

describe("encodeCheckpointRow", () => {
  it("writes display A–C then machine D–J (header length)", () => {
    const r = encodeCheckpointRow({ ...BASE, note: "đếm ví" });
    expect(r).toHaveLength(CHECKPOINTS_TAB.header.length);
    expect(r).toEqual([
      "01/11/2026 00:00",
      134_137_924,
      "đếm ví",
      ID,
      "2026-11-01T00:00:00+07:00",
      134_137_924,
      "2026-11-16T05:00:00.123Z",
      "",
      "web",
      "đếm ví",
    ]);
  });

  it("negative amounts stay signed numbers; display date is VN time", () => {
    const r = encodeCheckpointRow({
      ...BASE,
      at: "2026-11-30T17:30:00+07:00",
      amount: -250_000,
      deletedAt: "2026-11-16T06:00:00.000Z",
    });
    expect(r[0]).toBe("30/11/2026 17:30");
    expect(r[1]).toBe(-250_000);
    expect(r[5]).toBe(-250_000);
    expect(r[7]).toBe("2026-11-16T06:00:00.000Z");
  });
});

describe("decodeCheckpointRow", () => {
  it("round-trips every field (note, deleted, negative, zero)", () => {
    for (const rec of [
      BASE,
      { ...BASE, note: "a".repeat(NOTE_MAX_LENGTH) },
      { ...BASE, amount: -1, deletedAt: "2026-11-16T06:00:00.000Z" },
      { ...BASE, amount: 0, origin: "import" as const },
    ]) {
      expect(decodeCheckpointRow(encodeCheckpointRow(rec))).toEqual({
        kind: "ok",
        record: rec,
      });
    }
  });

  it("ignores the display columns (hand edits of A–C are not synced)", () => {
    const cells = row();
    cells[0] = "nonsense";
    cells[1] = 1;
    cells[2] = "sửa tay";
    expect(decodeCheckpointRow(cells)).toEqual({ kind: "ok", record: BASE });
  });

  it("normalises `at` to +07:00 and accepts digit-string amounts", () => {
    const d = decodeCheckpointRow(
      row({ at: "2026-10-31T17:00:00Z", amount: "-1500" }),
    );
    expect(d).toEqual({
      kind: "ok",
      record: { ...BASE, at: "2026-11-01T00:00:00+07:00", amount: -1500 },
    });
  });

  it("ragged rows: trailing empty cells (note, origin…) missing", () => {
    const cells = row().slice(0, 9); // note column absent
    expect(decodeCheckpointRow(cells)).toEqual({ kind: "ok", record: BASE });
    expect(malformed(row().slice(0, 8)).error).toMatch(/origin: empty/);
  });

  it("blank rows are skipped; display-only rows are malformed", () => {
    expect(decodeCheckpointRow([])).toEqual({ kind: "blank" });
    expect(decodeCheckpointRow(["", "", " "])).toEqual({ kind: "blank" });
    expect(malformed(["01/11/2026 00:00", 5, "tay"]).error).toMatch(/D–J/);
  });

  it.each([
    ["id", { id: "nope" }, /id: not a UUID/],
    ["at", { at: "01/11/2026" }, /at: not an ISO instant/],
    ["at empty", { at: "" }, /at: empty/],
    ["amount float", { amount: 1.5 }, /amount: not an integer/],
    ["amount text", { amount: "1.000" }, /amount: not an integer/],
    ["amount empty", { amount: "" }, /amount: empty/],
    ["amount unsafe", { amount: 2 ** 53 }, /amount: not an integer/],
    ["updated_at", { updated_at: "hôm qua" }, /updated_at/],
    ["deleted_at", { deleted_at: "x" }, /deleted_at/],
    ["origin", { origin: "ios" }, /origin: unexpected/],
    ["note", { note: "a".repeat(NOTE_MAX_LENGTH + 1) }, /note: longer/],
  ])("malformed %s", (_label, over, re) => {
    const d = malformed(row(over));
    expect(d.error).toMatch(re);
  });

  it("malformed rows keep the readable id for repair", () => {
    expect(malformed(row({ amount: "x" })).id).toBe(ID);
    expect(malformed(row({ id: "" })).id).toBeNull();
  });
});

describe("decodeCheckpointTab", () => {
  it("row indexes start at 2, blanks skipped, malformed reported", () => {
    const t = decodeCheckpointTab([row(), [], row({ origin: "x" })]);
    expect(t.rows).toEqual([{ rowIndex: 2, record: BASE }]);
    expect(t.malformed).toEqual([
      {
        table: "balance_checkpoints",
        rowIndex: 4,
        id: ID,
        error: 'origin: unexpected "x"',
      },
    ]);
  });
});
