/**
 * Codecs of the ADR 19 tabs (`loans`, `loan_entries`): A–C display
 * (written, never read) + machine columns in `*_SYNC_COLUMNS` order. Round
 * trip, display lookups, malformed rows. The jar tabs: `jar-codecs.test.ts`.
 */
import { LOAN_ENTRY_SYNC_COLUMNS, LOAN_SYNC_COLUMNS } from "@jars/db";
import { describe, expect, it } from "vitest";
import { NOTE_MAX_LENGTH } from "../domain/schemas";
import { LOAN_ENTRIES_TAB, LOANS_TAB } from "../sheets/specs";
import {
  buildDisplayLookup,
  decodeLoanEntryRow,
  decodeLoanRow,
  decodeLwwTab,
  encodeLoanEntryRow,
  encodeLoanRow,
  type LoanEntryRecord,
  type LoanRecord,
  LWW_TABLE_KEYS,
  LWW_TABLES,
  loanContentEqual,
  loanEntryContentEqual,
} from "./lww-tables";
import type { DecodeResult } from "./row-codec";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const L1 = id(21);
const U = "2026-11-18T05:00:00.123Z";
/** Larger than 2^31, well inside the safe-integer range. */
const BIG = 9_007_199_254_740_991; // Number.MAX_SAFE_INTEGER

const LOAN: LoanRecord = {
  id: L1,
  direction: "lend",
  person: "Anh Tuấn",
  note: "mượn mua xe — trả dần",
  dueDate: "2026-12-31",
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};
const ENTRY: LoanEntryRecord = {
  id: id(31),
  loanId: L1,
  kind: "principal",
  amount: 12_000_000,
  occurredAt: "2026-11-18T09:30:00+07:00",
  note: "chuyển khoản",
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};

const lookup = buildDisplayLookup({
  loans: [LOAN],
  loanEntries: [
    ENTRY,
    { ...ENTRY, id: id(32), kind: "repayment", amount: 2_000_000 },
    { ...ENTRY, id: id(33), kind: "repayment", amount: 1, deletedAt: U },
  ],
});

/** Machine columns from a column → value map (display cells as given). */
function rowOf(
  columns: readonly string[],
  base: Record<string, unknown>,
  over: Record<string, unknown> = {},
  display: unknown[] = ["x", "y", "z"],
): unknown[] {
  const v = { ...base, ...over };
  return [...display, ...columns.map((c) => v[c])];
}

const loanCells: Record<string, unknown> = {
  id: L1,
  direction: "lend",
  person: "Anh Tuấn",
  note: "mượn mua xe — trả dần",
  due_date: "2026-12-31",
  updated_at: U,
  deleted_at: "",
  origin: "web",
};
const entryCells: Record<string, unknown> = {
  id: id(31),
  loan_id: L1,
  kind: "principal",
  amount: 12_000_000,
  occurred_at: "2026-11-18T09:30:00+07:00",
  note: "chuyển khoản",
  updated_at: U,
  deleted_at: "",
  origin: "web",
};

function malformed(d: DecodeResult<unknown>) {
  if (d.kind !== "malformed") throw new Error(`expected malformed: ${d.kind}`);
  return d;
}

describe("encode: display A–C then machine columns (header length)", () => {
  it("loans: person, direction, outstanding over live entries", () => {
    const r = encodeLoanRow(LOAN, lookup);
    expect(r).toHaveLength(LOANS_TAB.header.length);
    expect(r.slice(0, 3)).toEqual(["Anh Tuấn", "Cho mượn", 10_000_000]);
    expect(r.slice(3)).toEqual(LOAN_SYNC_COLUMNS.map((c) => loanCells[c]));
    expect(encodeLoanRow({ ...LOAN, direction: "borrow" })[1]).toBe("Đi mượn");
    // no entries known → 0; over-repaid → clamped to 0
    expect(encodeLoanRow(LOAN)[2]).toBe(0);
    const over = buildDisplayLookup({
      loanEntries: [{ ...ENTRY, kind: "repayment", amount: 5 }],
    });
    expect(encodeLoanRow(LOAN, over)[2]).toBe(0);
  });

  it("loan_entries: person, kind label by direction, amount", () => {
    const r = encodeLoanEntryRow(ENTRY, lookup);
    expect(r).toHaveLength(LOAN_ENTRIES_TAB.header.length);
    expect(r.slice(0, 3)).toEqual(["Anh Tuấn", "Cho mượn", 12_000_000]);
    expect(r.slice(3)).toEqual(
      LOAN_ENTRY_SYNC_COLUMNS.map((c) => entryCells[c]),
    );
    expect(encodeLoanEntryRow({ ...ENTRY, kind: "repayment" }, lookup)[1]).toBe(
      "Nhận trả",
    );
    expect(encodeLoanEntryRow({ ...ENTRY, kind: "forgive" }, lookup)[1]).toBe(
      "Xoá nợ",
    );
    // loan unknown (arrived later / never): empty person, neutral label
    expect(encodeLoanEntryRow(ENTRY).slice(0, 2)).toEqual(["", "Gốc"]);
    expect(encodeLoanEntryRow({ ...ENTRY, kind: "repayment" })[1]).toBe("Trả");
  });
});

describe("round trip (encode → decode = same record)", () => {
  const cases = {
    loans: [
      LOAN,
      { ...LOAN, note: null, dueDate: null, direction: "borrow" },
      { ...LOAN, person: "Bà Năm (chợ Bến Thành)", deletedAt: U },
    ] satisfies LoanRecord[],
    loanEntries: [
      ENTRY,
      { ...ENTRY, amount: BIG, note: null },
      { ...ENTRY, kind: "forgive", note: "xoá nợ, không tính", deletedAt: U },
    ] satisfies LoanEntryRecord[],
  };

  it("loans (Vietnamese text, nulls)", () => {
    for (const r of cases.loans) {
      const d = decodeLoanRow(encodeLoanRow(r, lookup));
      expect(d).toEqual({ kind: "ok", record: r });
      if (d.kind === "ok") expect(loanContentEqual(d.record, r)).toBe(true);
    }
  });
  it("loan_entries (incl. MAX_SAFE_INTEGER)", () => {
    for (const r of cases.loanEntries) {
      const d = decodeLoanEntryRow(encodeLoanEntryRow(r, lookup));
      expect(d).toEqual({ kind: "ok", record: r });
      if (d.kind === "ok")
        expect(loanEntryContentEqual(d.record, r)).toBe(true);
    }
  });

  it("display cells are ignored on read (hand edits there are not synced)", () => {
    const cells = encodeLoanRow(LOAN, lookup);
    cells[0] = "Tên sửa tay";
    cells[2] = 999;
    expect(decodeLoanRow(cells)).toEqual({ kind: "ok", record: LOAN });
  });

  it("tolerates ragged rows, digit strings, empty display cells", () => {
    const d = decodeLoanEntryRow(
      rowOf(LOAN_ENTRY_SYNC_COLUMNS, entryCells, { amount: "12000000" }),
    );
    expect(d).toEqual({ kind: "ok", record: ENTRY });
    // empty optional cells (missing / "" / spaces) read as null
    const d2 = decodeLoanRow(
      rowOf(LOAN_SYNC_COLUMNS, loanCells, { note: "  ", due_date: undefined }),
    );
    expect(d2).toEqual({
      kind: "ok",
      record: { ...LOAN, note: null, dueDate: null },
    });
    // a whole-row display part missing (ragged at the start is impossible,
    // but empty display cells are fine)
    const noDisplay = rowOf(LOAN_SYNC_COLUMNS, loanCells, {}, ["", "", ""]);
    expect(decodeLoanRow(noDisplay)).toEqual({ kind: "ok", record: LOAN });
  });

  it("loan_entries.occurred_at is normalised to +07:00", () => {
    const d = decodeLoanEntryRow(
      rowOf(LOAN_ENTRY_SYNC_COLUMNS, entryCells, {
        occurred_at: "2026-11-18T02:30:00.000Z",
      }),
    );
    expect(d).toMatchObject({
      kind: "ok",
      record: { occurredAt: "2026-11-18T09:30:00+07:00" },
    });
  });
});

describe("malformed rows (MALFORMED_REMOTE_ROW)", () => {
  it("blank row → blank; display-only row → malformed without id", () => {
    expect(decodeLoanEntryRow([])).toEqual({ kind: "blank" });
    expect(decodeLoanRow(["", "", ""])).toEqual({ kind: "blank" });
    for (const decode of [decodeLoanRow, decodeLoanEntryRow]) {
      const m = malformed(decode(["gõ tay", "Tháng", 5000]));
      expect(m.id).toBeNull();
      expect(m.error).toContain("hand-entered");
    }
  });

  const loanBad: [string, Record<string, unknown>, string][] = [
    ["direction enum", { direction: "give" }, "direction"],
    ["person empty", { person: " " }, "person"],
    ["person too long", { person: "x".repeat(61) }, "person"],
    ["note too long", { note: "x".repeat(NOTE_MAX_LENGTH + 1) }, "note"],
    ["due_date not a date", { due_date: "31/12/2026" }, "due_date"],
    ["updated_at empty", { updated_at: "" }, "updated_at"],
  ];
  it.each(loanBad)("loans: %s", (_n, over, needle) => {
    const m = malformed(
      decodeLoanRow(rowOf(LOAN_SYNC_COLUMNS, loanCells, over)),
    );
    expect(m.error).toContain(needle);
    expect(m.id).toBe(L1);
  });

  const entryBad: [string, Record<string, unknown>, string][] = [
    ["kind enum", { kind: "interest" }, "kind"],
    ["amount 0", { amount: 0 }, "amount"],
    ["amount fraction", { amount: 0.5 }, "amount"],
    ["loan_id not uuid", { loan_id: "" }, "loan_id"],
    ["occurred_at invalid", { occurred_at: "18/11/2026" }, "occurred_at"],
    ["note too long", { note: "x".repeat(NOTE_MAX_LENGTH + 1) }, "note"],
  ];
  it.each(entryBad)("loan_entries: %s", (_n, over, needle) => {
    const m = malformed(
      decodeLoanEntryRow(rowOf(LOAN_ENTRY_SYNC_COLUMNS, entryCells, over)),
    );
    expect(m.error).toContain(needle);
    expect(m.id).toBe(id(31));
  });

  it("decodeLwwTab: bad rows go to `malformed` with table + rowIndex, others still decode", () => {
    const good = encodeLoanRow(LOAN);
    const bad = rowOf(LOAN_SYNC_COLUMNS, loanCells, {
      id: id(22),
      direction: "?",
    });
    const d = decodeLwwTab("loans", [good, [], bad]);
    expect(d.rows).toEqual([{ rowIndex: 2, record: LOAN }]);
    expect(d.malformed).toEqual([
      {
        table: "loans",
        rowIndex: 4,
        id: id(22),
        error: expect.stringContaining("direction"),
      },
    ]);
  });
});

describe("LWW_TABLES description", () => {
  it("every table: key, tab title = table, full-column range", () => {
    for (const k of LWW_TABLE_KEYS) {
      const def = LWW_TABLES[k];
      expect(def.key).toBe(k);
      expect(def.tab.title).toBe(def.table);
      expect(def.range.startsWith(`${def.table}!A:`)).toBe(true);
    }
  });
});
