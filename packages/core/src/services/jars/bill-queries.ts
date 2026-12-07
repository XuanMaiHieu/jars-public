import {
  categories,
  jarBillMarks,
  jarBills,
  jarOverrides,
  transactions,
} from "@jars/db";
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import type { JarsDb } from "../../db";
import type { BillCandidateView } from "../../domain/jar-plan-views";
import { monthSchema, uuidSchema } from "../../domain/schemas";
import {
  type BillTransaction,
  billCandidateDateRange,
  billMatchCandidates,
} from "../../jars/bills";
import { toVnIso } from "../../time";
import { parseOrThrow, type ServiceContext } from "../context";
import { assertLiveSpendJar, liveBillRow } from "./bills";
import { liveCategoryJarMap, liveJarsOrdered, openJarsOrdered } from "./shared";

export { suggestBillForTransaction } from "./bill-suggestion";

/** Danh sách giao dịch ứng viên cho khoản cố định trong `month` (PRD-07 §3.1). */
export function billCandidates(
  db: JarsDb,
  ctx: ServiceContext,
  billId: string,
  month: string,
): BillCandidateView[] {
  const id = parseOrThrow(uuidSchema, billId);
  const parsedMonth = parseOrThrow(monthSchema, month);
  const bill = liveBillRow(db, id);
  const jar = assertLiveSpendJar(db, bill.jarId);

  const todayVn = toVnIso(ctx.now()).slice(0, 10);
  const range = clampCandidateDateRange(parsedMonth, jar.startDate, todayVn);
  if (!range) return [];

  const liveJarIds = new Set(liveJarsOrdered(db).map((j) => j.id));
  const openJarIds = new Set(openJarsOrdered(db).map((j) => j.id));
  const catToJar = liveCategoryJarMap(db, openJarIds);
  const rows = loadCandidateExpenseRows(db, range.fromDate, range.toDate);
  const { rowById, billTxs } = filterJarBillTransactions(
    rows,
    bill.jarId,
    liveJarIds,
    catToJar,
  );
  if (billTxs.length === 0) return [];

  const paidMarks = loadPaidMarksForTxs(
    db,
    billTxs.map((t) => t.id),
  );
  const billNameById = loadBillNameMap(
    db,
    paidMarks.map((m) => m.billId),
  );
  const matched = billMatchCandidates({
    bill,
    month: parsedMonth,
    transactions: billTxs,
    marks: paidMarks,
    jarStartDate: jar.startDate,
    today: todayVn,
  });
  return mapCandidateViews(matched, rowById, billNameById);
}

function clampCandidateDateRange(
  month: string,
  jarStartDate: string,
  todayVn: string,
): { fromDate: string; toDate: string } | null {
  const range = billCandidateDateRange(month);
  const fromDate = jarStartDate > range.start ? jarStartDate : range.start;
  const toDate = todayVn < range.end ? todayVn : range.end;
  return fromDate > toDate ? null : { fromDate, toDate };
}

function loadCandidateExpenseRows(
  db: JarsDb,
  fromDate: string,
  toDate: string,
) {
  return db
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      amount: transactions.amount,
      note: transactions.note,
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      type: categories.type,
      deletedAt: transactions.deletedAt,
      overrideJarId: jarOverrides.jarId,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(
      jarOverrides,
      and(
        eq(jarOverrides.transactionId, transactions.id),
        isNull(jarOverrides.deletedAt),
      ),
    )
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(categories.type, "expense"),
        gte(transactions.occurredAt, `${fromDate}T00:00:00+07:00`),
        lte(transactions.occurredAt, `${toDate}T23:59:59.999+07:00`),
      ),
    )
    .all();
}

type CandidateExpenseRow = ReturnType<typeof loadCandidateExpenseRows>[number];

function filterJarBillTransactions(
  rows: readonly CandidateExpenseRow[],
  billJarId: string,
  openJarIds: ReadonlySet<string>,
  catToJar: ReadonlyMap<string, string>,
) {
  const rowById = new Map<string, CandidateExpenseRow & { date: string }>();
  const billTxs: BillTransaction[] = [];
  for (const row of rows) {
    const validOverride =
      row.overrideJarId !== null && openJarIds.has(row.overrideJarId)
        ? row.overrideJarId
        : null;
    const effectiveJarId =
      validOverride ?? catToJar.get(row.categoryId) ?? null;
    if (effectiveJarId !== billJarId) continue;
    const date = toVnIso(row.occurredAt).slice(0, 10);
    rowById.set(row.id, { ...row, date });
    billTxs.push({
      id: row.id,
      type: row.type,
      amount: row.amount,
      date,
      categoryId: row.categoryId,
      effectiveJarId,
      deletedAt: row.deletedAt,
    });
  }
  return { rowById, billTxs };
}

function loadPaidMarksForTxs(db: JarsDb, txIds: readonly string[]) {
  return db
    .select()
    .from(jarBillMarks)
    .where(
      and(
        eq(jarBillMarks.kind, "paid"),
        isNull(jarBillMarks.deletedAt),
        inArray(jarBillMarks.transactionId, [...txIds]),
      ),
    )
    .all();
}

function loadBillNameMap(
  db: JarsDb,
  billIds: readonly string[],
): Map<string, string> {
  const uniqueIds = [...new Set(billIds)];
  if (uniqueIds.length === 0) return new Map();
  return new Map(
    db
      .select({ id: jarBills.id, name: jarBills.name })
      .from(jarBills)
      .where(inArray(jarBills.id, uniqueIds))
      .all()
      .map((b) => [b.id, b.name]),
  );
}

function mapCandidateViews(
  matched: ReturnType<typeof billMatchCandidates>,
  rowById: ReadonlyMap<string, CandidateExpenseRow & { date: string }>,
  billNameById: ReadonlyMap<string, string>,
): BillCandidateView[] {
  return matched.flatMap((c) => {
    const meta = rowById.get(c.transactionId);
    if (!meta) return [];
    return [
      {
        transactionId: c.transactionId,
        occurredAt: meta.occurredAt,
        date: meta.date,
        amount: meta.amount,
        note: meta.note,
        categoryId: meta.categoryId,
        categoryName: meta.categoryName,
        sameCategory: c.sameCategory,
        amountDiff: c.amountDiff,
        daysDiff: c.daysDiff,
        assignedBillId: c.assignedBillId,
        assignedBillName:
          c.assignedBillId !== null
            ? (billNameById.get(c.assignedBillId) ?? null)
            : null,
        assignedMonth: c.assignedMonth,
      },
    ];
  });
}
