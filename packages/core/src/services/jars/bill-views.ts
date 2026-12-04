import { jarBillMarks, jarBills } from "@jars/db";
import { and, asc, inArray, isNull } from "drizzle-orm";
import type { JarBill, JarBillMark } from "../../domain/jar-plan-types";
import type {
  JarBillItemView,
  JarBillsView,
} from "../../domain/jar-plan-views";
import {
  type BillTransaction,
  billDueDate,
  billStatus,
  computeBillPaid,
  isBillActiveInMonth,
  isBillSkipped,
  jarBillReserve,
} from "../../jars/bills";
import { addMonths } from "../../time";
import { loadBillTxs } from "./bill-txs";
import type { JarRow, Reader } from "./shared";

export { loadBillTxs } from "./bill-txs";

function buildBillItemView(
  bill: JarBill,
  month: string,
  isPreviousMonth: boolean,
  paid: {
    paidAmount: number;
    paidCount: number;
    lastPaidDate: string | null;
    invalidMarkCount: number;
  },
  skipped: boolean,
  remaining: number,
  marks: JarBillMark[],
  todayVn: string,
  catToJar: ReadonlyMap<string, string>,
): JarBillItemView {
  const dueDate = billDueDate(month, bill.dueDay);
  const categoryJarMismatch =
    bill.categoryId !== null && catToJar.get(bill.categoryId) !== bill.jarId;
  return {
    bill,
    month,
    isPreviousMonth,
    dueDate,
    paidAmount: paid.paidAmount,
    paidCount: paid.paidCount,
    lastPaidDate: paid.lastPaidDate,
    invalidMarkCount: paid.invalidMarkCount,
    skipped,
    remaining,
    status: billStatus({
      amount: bill.amount,
      paidAmount: paid.paidAmount,
      paidCount: paid.paidCount,
      lastPaidDate: paid.lastPaidDate,
      skipped,
      dueDate,
      today: todayVn,
    }),
    marks,
    ...(categoryJarMismatch ? { categoryJarMismatch: true } : {}),
  };
}

function collectPrevMonthUnpaidItems(
  jar: JarRow,
  jarBillList: readonly JarBill[],
  ctx: JarBillsBuildCtx,
): JarBillItemView[] {
  const items: JarBillItemView[] = [];
  for (const bill of jarBillList) {
    if (!isBillActiveInMonth(bill, ctx.prevMonth)) continue;
    const prevMarks = ctx.marksByKey.get(`${bill.id}:${ctx.prevMonth}`) ?? [];
    const paid = computeBillPaid(
      bill,
      ctx.prevMonth,
      jar.startDate,
      ctx.todayVn,
      prevMarks,
      ctx.txById,
    );
    const skipped = isBillSkipped(
      bill.id,
      ctx.prevMonth,
      paid.paidAmount,
      prevMarks,
    );
    if (paid.paidAmount === 0 && !skipped) {
      items.push(
        buildBillItemView(
          bill,
          ctx.prevMonth,
          true,
          paid,
          false,
          bill.amount,
          prevMarks,
          ctx.todayVn,
          ctx.catToJar,
        ),
      );
    }
  }
  return items;
}

interface JarBillsBuildCtx {
  currentMonth: string;
  prevMonth: string;
  todayVn: string;
  allMarks: readonly JarBillMark[];
  marksByKey: ReadonlyMap<string, JarBillMark[]>;
  billTxs: readonly BillTransaction[];
  txById: ReadonlyMap<string, BillTransaction>;
  catToJar: ReadonlyMap<string, string>;
}

function buildSingleJarBillsView(
  jar: JarRow,
  jarBillList: readonly JarBill[],
  jarBalance: number,
  ctx: JarBillsBuildCtx,
): JarBillsView | null {
  const reserve = jarBillReserve({
    jarId: jar.id,
    jarStartDate: jar.startDate,
    jarBalance,
    month: ctx.currentMonth,
    today: ctx.todayVn,
    bills: jarBillList,
    marks: ctx.allMarks,
    transactions: ctx.billTxs,
  });

  const billById = new Map(jarBillList.map((b) => [b.id, b]));
  const items: JarBillItemView[] = reserve.items.flatMap((item) => {
    const bill = billById.get(item.billId);
    if (!bill) return [];
    return [
      buildBillItemView(
        bill,
        ctx.currentMonth,
        false,
        item,
        item.skipped,
        item.remaining,
        ctx.marksByKey.get(`${bill.id}:${ctx.currentMonth}`) ?? [],
        ctx.todayVn,
        ctx.catToJar,
      ),
    ];
  });
  items.push(...collectPrevMonthUnpaidItems(jar, jarBillList, ctx));
  return items.length > 0
    ? {
        month: ctx.currentMonth,
        reserved: reserve.reserved,
        available: reserve.available,
        items,
      }
    : null;
}

function loadSpendBillsAndMarks(
  r: Reader,
  spendJarIds: readonly string[],
  months: readonly [string, string],
): { allBills: JarBill[]; allMarks: JarBillMark[] } {
  const allBills = r
    .select()
    .from(jarBills)
    .where(
      and(
        inArray(jarBills.jarId, [...spendJarIds]),
        isNull(jarBills.deletedAt),
      ),
    )
    .orderBy(asc(jarBills.sortOrder), asc(jarBills.id))
    .all();
  if (allBills.length === 0) return { allBills: [], allMarks: [] };
  const allMarks = r
    .select()
    .from(jarBillMarks)
    .where(
      and(
        inArray(
          jarBillMarks.billId,
          allBills.map((b) => b.id),
        ),
        inArray(jarBillMarks.month, [...months]),
        isNull(jarBillMarks.deletedAt),
      ),
    )
    .all();
  return { allBills, allMarks };
}

function groupByKey<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return map;
}

function collectPaidTxIds(marks: readonly JarBillMark[]): string[] {
  return [
    ...new Set(
      marks
        .filter((m) => m.kind === "paid" && m.transactionId !== null)
        .map((m) => m.transactionId as string),
    ),
  ];
}

/**
 * Tính `JarBillsView` cho mọi hũ `spend` trong một lượt đọc batch (PRD-07 §4):
 * chỉ đọc `jar_bills`, `jar_bill_marks` của 2 tháng và giao dịch theo `id IN (...)`.
 */
export function buildJarBillsMap(
  r: Reader,
  spendJars: readonly JarRow[],
  jarBalances: ReadonlyMap<string, number>,
  catToJar: ReadonlyMap<string, string>,
  openJarIds: ReadonlySet<string>,
  todayVn: string,
): Map<string, JarBillsView> {
  const result = new Map<string, JarBillsView>();
  if (spendJars.length === 0) return result;

  const currentMonth = todayVn.slice(0, 7);
  const prevMonth = addMonths(currentMonth, -1);
  const { allBills, allMarks } = loadSpendBillsAndMarks(
    r,
    spendJars.map((j) => j.id),
    [currentMonth, prevMonth],
  );
  if (allBills.length === 0) return result;

  const txIds = collectPaidTxIds(allMarks);
  const billTxs = loadBillTxs(r, txIds, openJarIds, catToJar);
  const billsByJar = groupByKey(allBills, (b) => b.jarId);
  const buildCtx: JarBillsBuildCtx = {
    currentMonth,
    prevMonth,
    todayVn,
    allMarks,
    marksByKey: groupByKey(allMarks, (m) => `${m.billId}:${m.month}`),
    billTxs,
    txById: new Map(billTxs.map((t) => [t.id, t])),
    catToJar,
  };

  for (const jar of spendJars) {
    const jarBillList = billsByJar.get(jar.id);
    if (!jarBillList?.length) continue;
    const balance = jarBalances.get(jar.id) ?? 0;
    const view = buildSingleJarBillsView(jar, jarBillList, balance, buildCtx);
    if (view) result.set(jar.id, view);
  }
  return result;
}
