import {
  categories,
  jarBillMarks,
  jarBills,
  jarOverrides,
  transactions,
} from "@jars/db";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { JarsDb } from "../../db";
import { JarsError } from "../../domain/errors";
import type { JarBill, JarBillMark } from "../../domain/jar-plan-types";
import type { TransactionBillSuggestion } from "../../domain/jar-plan-views";
import { uuidSchema } from "../../domain/schemas";
import { suggestBillForExpense } from "../../jars/bills";
import { toVnIso } from "../../time";
import { parseOrThrow, type ServiceContext } from "../context";
import { loadBillTxs } from "./bill-views";
import { liveCategoryJarMap, liveJarsOrdered, openJarsOrdered } from "./shared";

/** Gợi ý khoản cố định khớp nhất cho một giao dịch chi (PRD-07 §3.2). */
export function suggestBillForTransaction(
  db: JarsDb,
  ctx: ServiceContext,
  txId: string,
): TransactionBillSuggestion | null {
  const id = parseOrThrow(uuidSchema, txId);
  const txRow = loadTxWithOverride(db, id);
  if (txRow.type !== "expense") return null;

  const resolved = resolveSpendJarForTx(db, txRow);
  if (!resolved) return null;
  const { jar, liveJarIds, catToJar } = resolved;

  const bills = loadJarLiveBills(db, jar.id);
  if (bills.length === 0) return null;

  const todayVn = toVnIso(ctx.now()).slice(0, 10);
  const txDate = toVnIso(txRow.occurredAt).slice(0, 10);
  const month = txDate.slice(0, 7);
  const marks = loadMarksForSuggestion(
    db,
    bills.map((b) => b.id),
    month,
    id,
  );
  const markTxs = loadBillTxs(
    db,
    collectPaidTxIds(marks),
    liveJarIds,
    catToJar,
  );
  const suggestion = suggestBillForExpense({
    transaction: {
      id: txRow.id,
      type: txRow.type,
      amount: txRow.amount,
      date: txDate,
      categoryId: txRow.categoryId,
      effectiveJarId: jar.id,
      deletedAt: txRow.deletedAt,
    },
    month,
    jarStartDate: jar.startDate,
    today: todayVn,
    bills,
    marks,
    transactions: markTxs,
  });
  return mapSuggestionResult(id, jar.id, month, bills, suggestion);
}

function resolveSpendJarForTx(
  db: JarsDb,
  txRow: { overrideJarId: string | null; categoryId: string },
) {
  const openJars = openJarsOrdered(db);
  const openJarById = new Map(openJars.map((j) => [j.id, j]));
  const openJarIds = new Set(openJarById.keys());
  const liveJarIds = new Set(liveJarsOrdered(db).map((j) => j.id));
  const catToJar = liveCategoryJarMap(db, openJarIds);
  const validOverride =
    txRow.overrideJarId !== null && liveJarIds.has(txRow.overrideJarId)
      ? txRow.overrideJarId
      : null;
  const effectiveJarId =
    validOverride ?? catToJar.get(txRow.categoryId) ?? null;
  const jar =
    effectiveJarId !== null ? openJarById.get(effectiveJarId) : undefined;
  return jar?.kind === "spend" ? { jar, liveJarIds, catToJar } : null;
}

function loadTxWithOverride(db: JarsDb, id: string) {
  const txRow = db
    .select({
      id: transactions.id,
      amount: transactions.amount,
      occurredAt: transactions.occurredAt,
      categoryId: transactions.categoryId,
      deletedAt: transactions.deletedAt,
      type: categories.type,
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
    .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
    .get();
  if (!txRow) throw new JarsError("NOT_FOUND", `Transaction ${id} not found`);
  return txRow;
}

function loadJarLiveBills(db: JarsDb, jarId: string): JarBill[] {
  return db
    .select()
    .from(jarBills)
    .where(and(eq(jarBills.jarId, jarId), isNull(jarBills.deletedAt)))
    .orderBy(asc(jarBills.sortOrder), asc(jarBills.id))
    .all();
}

function loadMarksForSuggestion(
  db: JarsDb,
  billIds: readonly string[],
  month: string,
  txId: string,
): JarBillMark[] {
  const monthMarks = db
    .select()
    .from(jarBillMarks)
    .where(
      and(
        inArray(jarBillMarks.billId, [...billIds]),
        eq(jarBillMarks.month, month),
        isNull(jarBillMarks.deletedAt),
      ),
    )
    .all();
  const txPaidMarks = db
    .select()
    .from(jarBillMarks)
    .where(
      and(
        eq(jarBillMarks.transactionId, txId),
        eq(jarBillMarks.kind, "paid"),
        isNull(jarBillMarks.deletedAt),
      ),
    )
    .all();
  return [...monthMarks, ...txPaidMarks];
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

function mapSuggestionResult(
  transactionId: string,
  jarId: string,
  month: string,
  bills: readonly JarBill[],
  suggestion: ReturnType<typeof suggestBillForExpense>,
): TransactionBillSuggestion | null {
  if (!suggestion) return null;
  const billById = new Map(bills.map((b) => [b.id, b]));
  const primary = billById.get(suggestion.primary.id);
  if (!primary) return null;
  const others = suggestion.others.flatMap((b) => {
    const full = billById.get(b.id);
    return full ? [full] : [];
  });
  return { transactionId, jarId, month, primary, others };
}
