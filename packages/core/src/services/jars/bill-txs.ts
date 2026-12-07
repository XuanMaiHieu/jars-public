import { categories, jarOverrides, transactions } from "@jars/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { JarsTx } from "../../db";
import { JarsError } from "../../domain/errors";
import type { BillTransaction } from "../../jars/bills";
import { addMonths, toVnIso } from "../../time";
import {
  liveCategoryJarMap,
  liveJarsOrdered,
  openJarsOrdered,
  type Reader,
} from "./shared";

/** Đọc giao dịch theo `id IN (...)` kèm hũ hiệu lực cho hàm thuần `bills`. */
export function loadBillTxs(
  r: Reader,
  txIds: readonly string[],
  openJarIds: ReadonlySet<string>,
  catToJar: ReadonlyMap<string, string>,
): BillTransaction[] {
  if (txIds.length === 0) return [];
  const rows = r
    .select({
      id: transactions.id,
      type: categories.type,
      amount: transactions.amount,
      occurredAt: transactions.occurredAt,
      categoryId: transactions.categoryId,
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
    .where(inArray(transactions.id, [...txIds]))
    .all();

  return rows.map((row) => {
    const validOverride =
      row.overrideJarId !== null && openJarIds.has(row.overrideJarId)
        ? row.overrideJarId
        : null;
    return {
      id: row.id,
      type: row.type,
      amount: row.amount,
      date: toVnIso(row.occurredAt).slice(0, 10),
      categoryId: row.categoryId,
      effectiveJarId: validOverride ?? catToJar.get(row.categoryId) ?? null,
      deletedAt: row.deletedAt,
    };
  });
}

/** Kiểm tra giao dịch chi hợp lệ để gắn đánh dấu đã chi cho khoản cố định. */
export function assertEligiblePaidTx(
  tx: JarsTx,
  txId: string,
  billJarId: string,
  jarStartDate: string,
  month: string,
  todayVn: string,
): void {
  const txRow = tx
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      categoryId: transactions.categoryId,
      type: categories.type,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(eq(transactions.id, txId), isNull(transactions.deletedAt)))
    .get();
  if (!txRow) throw new JarsError("NOT_FOUND", `Transaction ${txId} not found`);
  if (txRow.type !== "expense") {
    throw new JarsError(
      "VALIDATION",
      "Chỉ giao dịch chi mới được đánh dấu đã chi",
    );
  }
  const txDate = toVnIso(txRow.occurredAt).slice(0, 10);
  const txMonth = txDate.slice(0, 7);
  if (month !== txMonth && month !== addMonths(txMonth, -1)) {
    throw new JarsError(
      "VALIDATION",
      "Chỉ đánh dấu được cho tháng của giao dịch hoặc tháng trước",
    );
  }
  if (txDate < jarStartDate || txDate > todayVn) {
    throw new JarsError(
      "VALIDATION",
      "Giao dịch nằm ngoài thời gian hiệu lực của hũ",
    );
  }
  if (resolveEffectiveJar(tx, txRow.id, txRow.categoryId) !== billJarId) {
    throw new JarsError(
      "VALIDATION",
      "Giao dịch không thuộc hũ của khoản cố định này",
    );
  }
}

function resolveEffectiveJar(
  r: Reader,
  txId: string,
  categoryId: string,
): string | null {
  const liveJarIds = new Set(liveJarsOrdered(r).map((j) => j.id));
  const openJarIds = new Set(openJarsOrdered(r).map((j) => j.id));
  const ovr = r
    .select({ jarId: jarOverrides.jarId })
    .from(jarOverrides)
    .where(
      and(eq(jarOverrides.transactionId, txId), isNull(jarOverrides.deletedAt)),
    )
    .get();
  if (ovr && liveJarIds.has(ovr.jarId)) return ovr.jarId;
  return liveCategoryJarMap(r, openJarIds).get(categoryId) ?? null;
}
