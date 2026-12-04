/**
 * Codecs of the bill / goal-cycle tabs (ADR 24 / 25, G-03b): display column
 * A (written, never read) + machine columns in `*_SYNC_COLUMNS` order.
 * Round trip per table, display lookups, every malformed rule of
 * sync-protocol §2 (deterministic ids included).
 */
import {
  GOAL_CYCLE_MARK_SYNC_COLUMNS,
  JAR_BILL_MARK_SYNC_COLUMNS,
  JAR_BILL_SYNC_COLUMNS,
} from "@jars/db";
import { describe, expect, it } from "vitest";
import {
  goalCycleSkipMarkId,
  jarBillPaidMarkId,
  jarBillSkipMarkId,
} from "../domain/ids";
import {
  GOAL_CYCLE_MARKS_TAB,
  JAR_BILL_MARKS_TAB,
  JAR_BILLS_TAB,
} from "../sheets/specs";
import type { DecodeResult, SheetCell } from "./codec-cells";
import {
  encodeGoalCycleMarkRow,
  encodeJarBillMarkRow,
  encodeJarBillRow,
  type GoalCycleMarkRecord,
  goalCycleMarkContentEqual,
  type JarBillMarkRecord,
  type JarBillRecord,
  jarBillContentEqual,
  jarBillMarkContentEqual,
} from "./jar-plan-codecs";
import {
  decodeGoalCycleMarkRow,
  decodeJarBillMarkRow,
  decodeJarBillRow,
} from "./jar-plan-decoders";
import { buildDisplayLookup, LWW_TABLE_KEYS, LWW_TABLES } from "./lww-tables";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const U = "2026-12-01T05:00:00.123Z";
const JAR = id(1);
const BILL = id(2);
const TX = id(3);
const CAT = id(4);

const BILL_REC: JarBillRecord = {
  id: BILL,
  jarId: JAR,
  name: "Tiền nhà",
  amount: 5_000_000,
  dueDay: 31,
  categoryId: CAT,
  startMonth: "2026-12",
  endMonth: "2027-11",
  sortOrder: 1,
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};
const PAID: JarBillMarkRecord = {
  id: jarBillPaidMarkId(TX),
  billId: BILL,
  month: "2026-12",
  kind: "paid",
  transactionId: TX,
  updatedAt: U,
  deletedAt: null,
  origin: "android",
};
const SKIP: JarBillMarkRecord = {
  id: jarBillSkipMarkId(BILL, "2027-01"),
  billId: BILL,
  month: "2027-01",
  kind: "skip",
  transactionId: null,
  updatedAt: U,
  deletedAt: "2026-12-02T01:00:00.000Z",
  origin: "web",
};
const GOAL_SKIP: GoalCycleMarkRecord = {
  id: goalCycleSkipMarkId(JAR, "2026-12-01", "2027-03-01"),
  jarId: JAR,
  cycleStart: "2026-12-01",
  cycleDeadline: "2027-03-01",
  kind: "skip",
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};

const lookup = buildDisplayLookup({
  jars: [{ id: JAR, name: "Thiết yếu" }],
  jarBills: [{ id: BILL, name: "Tiền nhà" }],
});

/** The encoded row with machine cell `col` replaced by `value`. */
function withCell<C extends string>(
  row: SheetCell[],
  cols: readonly C[],
  col: C,
  value: SheetCell,
): SheetCell[] {
  const out = [...row];
  out[1 + cols.indexOf(col)] = value;
  return out;
}

function malformedError<T>(d: DecodeResult<T>): string {
  if (d.kind !== "malformed") throw new Error(`expected malformed: ${d.kind}`);
  return d.error;
}

describe("jar_bills codec", () => {
  it("encode: cột A = tên hũ, rồi cột máy đúng thứ tự header; round trip", () => {
    const row = encodeJarBillRow(BILL_REC, lookup);
    expect(row).toEqual([
      "Thiết yếu",
      BILL,
      JAR,
      "Tiền nhà",
      5_000_000,
      31,
      CAT,
      "2026-12",
      "2027-11",
      1,
      U,
      "",
      "web",
    ]);
    expect(row).toHaveLength(JAR_BILLS_TAB.header.length);
    const d = decodeJarBillRow(row);
    expect(d.kind === "ok" && jarBillContentEqual(d.record, BILL_REC)).toBe(
      true,
    );
  });

  it("danh mục rỗng, không tháng kết thúc, hũ không tra được → ô rỗng, vẫn đọc lại được", () => {
    const rec = { ...BILL_REC, categoryId: null, endMonth: null };
    const row = encodeJarBillRow(rec);
    expect(row[0]).toBe("");
    expect(decodeJarBillRow(row)).toEqual({ kind: "ok", record: rec });
  });

  it("số tiền là chuỗi số nguyên (gõ tay) vẫn đọc được", () => {
    const row = withCell(
      encodeJarBillRow(BILL_REC),
      JAR_BILL_SYNC_COLUMNS,
      "amount",
      "5000000",
    );
    expect(decodeJarBillRow(row)).toMatchObject({
      kind: "ok",
      record: { amount: 5_000_000 },
    });
  });

  it.each([
    ["name", "", "name: empty"],
    ["name", "x".repeat(41), "name: invalid"],
    ["amount", 0, "amount: must be > 0"],
    ["amount", 1.5, "amount: not an integer"],
    ["amount", -100, "amount: must be > 0"],
    ["due_day", 0, "due_day: must be 1–31"],
    ["due_day", 32, "due_day: must be 1–31"],
    ["category_id", "cafe", "category_id: not a UUID"],
    ["start_month", "2026-13", "start_month: not a month"],
    ["start_month", "2026-12-01", "start_month: not a month"],
    ["end_month", "2026-11", "end_month: before start_month"],
    ["jar_id", "", "jar_id: empty"],
    ["sort_order", -1, "sort_order: negative"],
    ["origin", "ios", "origin: unexpected"],
  ] as const)("%s = %j → malformed (%s)", (col, value, msg) => {
    const row = withCell(
      encodeJarBillRow(BILL_REC),
      JAR_BILL_SYNC_COLUMNS,
      col,
      value,
    );
    expect(malformedError(decodeJarBillRow(row))).toContain(msg);
  });

  it("dòng chỉ có cột hiển thị (gõ tay) → malformed; dòng trống → blank", () => {
    expect(decodeJarBillRow(["Thiết yếu"]).kind).toBe("malformed");
    expect(decodeJarBillRow([]).kind).toBe("blank");
  });
});

describe("jar_bill_marks codec", () => {
  it("paid và skip: cột A = tên khoản, round trip", () => {
    for (const rec of [PAID, SKIP]) {
      const row = encodeJarBillMarkRow(rec, lookup);
      expect(row[0]).toBe("Tiền nhà");
      expect(row).toHaveLength(JAR_BILL_MARKS_TAB.header.length);
      const d = decodeJarBillMarkRow(row);
      expect(d.kind === "ok" && jarBillMarkContentEqual(d.record, rec)).toBe(
        true,
      );
    }
  });

  it.each([
    ["kind", "late", "kind: unexpected"],
    ["month", "2026-1", "month: not a month"],
    ["bill_id", "x", "bill_id: not a UUID"],
  ] as const)("%s = %j → malformed (%s)", (col, value, msg) => {
    const row = withCell(
      encodeJarBillMarkRow(PAID),
      JAR_BILL_MARK_SYNC_COLUMNS,
      col,
      value,
    );
    expect(malformedError(decodeJarBillMarkRow(row))).toContain(msg);
  });

  it("paid thiếu transaction_id, skip có transaction_id → malformed", () => {
    const paidNoTx = withCell(
      encodeJarBillMarkRow(PAID),
      JAR_BILL_MARK_SYNC_COLUMNS,
      "transaction_id",
      "",
    );
    const skipWithTx = withCell(
      encodeJarBillMarkRow(SKIP),
      JAR_BILL_MARK_SYNC_COLUMNS,
      "transaction_id",
      TX,
    );
    for (const row of [paidNoTx, skipWithTx]) {
      expect(malformedError(decodeJarBillMarkRow(row))).toContain(
        "transaction_id: required for paid, empty for skip",
      );
    }
  });

  it("id không phải id tất định → malformed (paid theo giao dịch, skip theo khoản + tháng)", () => {
    const paidOtherTx = withCell(
      encodeJarBillMarkRow(PAID),
      JAR_BILL_MARK_SYNC_COLUMNS,
      "transaction_id",
      id(9),
    );
    const skipOtherMonth = withCell(
      encodeJarBillMarkRow(SKIP),
      JAR_BILL_MARK_SYNC_COLUMNS,
      "month",
      "2027-02",
    );
    const randomId = withCell(
      encodeJarBillMarkRow(SKIP),
      JAR_BILL_MARK_SYNC_COLUMNS,
      "id",
      id(8),
    );
    expect(malformedError(decodeJarBillMarkRow(paidOtherTx))).toContain(
      "id: not the deterministic paid id",
    );
    for (const row of [skipOtherMonth, randomId]) {
      const d = decodeJarBillMarkRow(row);
      expect(malformedError(d)).toContain("id: not the deterministic skip id");
    }
    expect(decodeJarBillMarkRow(randomId)).toMatchObject({ id: id(8) });
  });
});

describe("goal_cycle_marks codec", () => {
  it("cột A = tên hũ mục tiêu, round trip", () => {
    const row = encodeGoalCycleMarkRow(GOAL_SKIP, lookup);
    expect(row[0]).toBe("Thiết yếu");
    expect(row).toHaveLength(GOAL_CYCLE_MARKS_TAB.header.length);
    const d = decodeGoalCycleMarkRow(row);
    expect(
      d.kind === "ok" && goalCycleMarkContentEqual(d.record, GOAL_SKIP),
    ).toBe(true);
  });

  it.each([
    ["kind", "paid", "kind: unexpected"],
    ["cycle_start", "2026-12", "cycle_start: not a date"],
    ["cycle_deadline", "2027-02-30", "cycle_deadline: not a date"],
    ["cycle_deadline", "2026-11-30", "cycle_deadline: before cycle_start"],
    ["cycle_start", "2026-12-02", "id: not goalCycleSkipMarkId"],
    ["jar_id", id(7), "id: not goalCycleSkipMarkId"],
  ] as const)("%s = %j → malformed (%s)", (col, value, msg) => {
    const row = withCell(
      encodeGoalCycleMarkRow(GOAL_SKIP),
      GOAL_CYCLE_MARK_SYNC_COLUMNS,
      col,
      value,
    );
    expect(malformedError(decodeGoalCycleMarkRow(row))).toContain(msg);
  });
});

describe("đăng ký LWW", () => {
  it("3 bảng nằm sau asset_prices, tab + range khớp specs", () => {
    expect(LWW_TABLE_KEYS.slice(-4)).toEqual([
      "assetPrices",
      "jarBills",
      "jarBillMarks",
      "goalCycleMarks",
    ]);
    expect(LWW_TABLES.jarBills).toMatchObject({
      table: "jar_bills",
      tab: JAR_BILLS_TAB,
      range: "jar_bills!A:M",
    });
    expect(LWW_TABLES.jarBillMarks.range).toBe("jar_bill_marks!A:I");
    expect(LWW_TABLES.goalCycleMarks.range).toBe("goal_cycle_marks!A:I");
  });
});
