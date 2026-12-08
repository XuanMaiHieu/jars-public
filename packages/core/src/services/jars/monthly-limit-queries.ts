import {
  categories,
  jarBillMarks,
  jarBills,
  jarOverrides,
  transactions,
} from "@jars/db";
import { and, eq, gte, inArray, isNotNull, isNull, lt, lte } from "drizzle-orm";
import type { JarView } from "../../domain/types";
import { evaluateJarMonthlyLimit } from "../../jars/monthly-limit";
import { monthRange } from "../../time";
import { activeOverrideJoinCond, type JarRow, type Reader } from "./shared";

export interface BillLimitAdjustment {
  billExcluded: number;
  billOverpay: number;
}

/**
 * Tính phần chi khoản cố định được loại trừ khỏi giới hạn chi tháng và phần
 * vượt khoản cố định phải trừ tiếp vào giới hạn (`ADR 27`).
 */
export function computeBillLimitAdjustments(
  r: Reader,
  spendJars: readonly JarRow[],
  catToJar: ReadonlyMap<string, string>,
  liveJarIds: ReadonlySet<string>,
  month: string,
  untilVn: string,
): Map<string, BillLimitAdjustment> {
  const limitedJars = spendJars.filter((j) => j.monthlyLimit != null);
  const out = new Map<string, BillLimitAdjustment>();
  if (limitedJars.length === 0) return out;

  const { start: mStart, end: mEnd } = monthRange(month);
  if (mStart > untilVn) return out;

  const jarById = new Map(limitedJars.map((j) => [j.id, j]));
  const jarIds = limitedJars.map((j) => j.id);
  const liveJarList = [...liveJarIds];

  const rows = r
    .select({
      jarId: jarBills.jarId,
      billId: jarBills.id,
      billAmount: jarBills.amount,
      markMonth: jarBillMarks.month,
      txId: transactions.id,
      txAmount: transactions.amount,
      txOccurredAt: transactions.occurredAt,
      txCategoryId: transactions.categoryId,
      overrideJarId: jarOverrides.jarId,
    })
    .from(jarBillMarks)
    .innerJoin(jarBills, eq(jarBills.id, jarBillMarks.billId))
    .innerJoin(transactions, eq(transactions.id, jarBillMarks.transactionId))
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(jarOverrides, activeOverrideJoinCond(liveJarList))
    .where(
      and(
        isNull(jarBillMarks.deletedAt),
        isNull(jarBills.deletedAt),
        isNull(transactions.deletedAt),
        eq(jarBillMarks.kind, "paid"),
        isNotNull(jarBillMarks.transactionId),
        inArray(jarBills.jarId, jarIds),
        eq(categories.type, "expense"),
        gte(transactions.occurredAt, mStart),
        lt(transactions.occurredAt, mEnd),
        lte(transactions.occurredAt, untilVn),
      ),
    )
    .all();

  const grouped = new Map<
    string,
    { jarId: string; billAmount: number; seenTx: Set<string>; paidSum: number }
  >();

  for (const row of rows) {
    const jar = jarById.get(row.jarId);
    if (!jar) continue;
    if (row.txOccurredAt < `${jar.startDate}T00:00:00+07:00`) continue;
    const effectiveJar =
      row.overrideJarId ?? catToJar.get(row.txCategoryId) ?? null;
    if (effectiveJar !== row.jarId) continue;

    const key = `${row.jarId}:${row.billId}:${row.markMonth}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = {
        jarId: row.jarId,
        billAmount: row.billAmount,
        seenTx: new Set<string>(),
        paidSum: 0,
      };
      grouped.set(key, entry);
    }
    if (entry.seenTx.has(row.txId)) continue;
    entry.seenTx.add(row.txId);
    entry.paidSum += row.txAmount;
  }

  for (const entry of grouped.values()) {
    const excluded = Math.min(entry.paidSum, entry.billAmount);
    const overpay = Math.max(0, entry.paidSum - entry.billAmount);
    const cur = out.get(entry.jarId) ?? { billExcluded: 0, billOverpay: 0 };
    cur.billExcluded += excluded;
    cur.billOverpay += overpay;
    out.set(entry.jarId, cur);
  }

  return out;
}

/** Gắn `monthlyLimitStatus` cho mọi hũ `spend` vào `viewById`. */
export function attachSpendJarMonthlyLimits(
  r: Reader,
  openJars: readonly JarRow[],
  viewById: ReadonlyMap<string, JarView>,
  catToJar: ReadonlyMap<string, string>,
  liveJarIds: ReadonlySet<string>,
  month: string,
  untilVn: string,
): void {
  const spendJars = openJars.filter((j) => j.kind === "spend");
  const todayVn = untilVn.slice(0, 10);
  const adjustments = computeBillLimitAdjustments(
    r,
    spendJars,
    catToJar,
    liveJarIds,
    month,
    untilVn,
  );

  for (const j of spendJars) {
    const view = viewById.get(j.id);
    if (!view) continue;
    if (j.monthlyLimit == null) {
      view.monthlyLimitStatus = null;
      continue;
    }
    const adj = adjustments.get(j.id) ?? { billExcluded: 0, billOverpay: 0 };
    view.monthlyLimitStatus = evaluateJarMonthlyLimit({
      month,
      todayVn,
      limit: j.monthlyLimit,
      monthSpent: view.monthSpent,
      billExcluded: adj.billExcluded,
      billOverpay: adj.billOverpay,
      balance: view.balance,
      reserved: view.bills?.reserved ?? 0,
    });
  }
}
