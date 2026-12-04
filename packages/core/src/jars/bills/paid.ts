import type {
  BillMark,
  BillPaidSummary,
  BillRule,
  BillTransaction,
} from "./types";

/**
 * Kiểm tra một giao dịch có hợp lệ để tính vào `đã chi(b, M)` theo PRD-07 §3.3:
 * giao dịch sống, loại chi, hũ hiệu lực = hũ của khoản, `jarStartDate ≤ date ≤ today`.
 */
export function isBillTransactionEligible(
  tx: BillTransaction,
  jarId: string,
  jarStartDate: string,
  today: string,
): boolean {
  if (tx.deletedAt !== null) return false;
  if (tx.type !== "expense") return false;
  if (tx.effectiveJarId !== jarId) return false;
  return tx.date >= jarStartDate && tx.date <= today;
}

/**
 * Tính `đã chi(b, M)` của một khoản cố định trong tháng `month` (PRD-07 §3.3).
 * Chỉ cộng giao dịch hợp lệ có mark `paid(b, M)` còn sống; ghi nhận số mark bị lệch/mất hiệu lực.
 */
export function computeBillPaid(
  bill: Pick<BillRule, "id" | "jarId">,
  month: string,
  jarStartDate: string,
  today: string,
  marks: readonly BillMark[],
  transactions:
    | readonly BillTransaction[]
    | ReadonlyMap<string, BillTransaction>,
): BillPaidSummary {
  const txById = toTransactionMap(transactions);
  const countedTxIds = new Set<string>();
  let paidAmount = 0;
  let paidCount = 0;
  let lastPaidDate: string | null = null;
  let invalidMarkCount = 0;

  for (const mark of marks) {
    if (!isLivePaidMarkForBill(mark, bill.id, month)) continue;
    if (mark.transactionId === null) {
      invalidMarkCount += 1;
      continue;
    }
    if (countedTxIds.has(mark.transactionId)) continue;

    const tx = txById.get(mark.transactionId);
    if (
      tx === undefined ||
      !isBillTransactionEligible(tx, bill.jarId, jarStartDate, today)
    ) {
      invalidMarkCount += 1;
      continue;
    }

    countedTxIds.add(tx.id);
    paidAmount += tx.amount;
    paidCount += 1;
    if (lastPaidDate === null || tx.date > lastPaidDate) {
      lastPaidDate = tx.date;
    }
  }

  return { paidAmount, paidCount, lastPaidDate, invalidMarkCount };
}

function isLivePaidMarkForBill(
  mark: BillMark,
  billId: string,
  month: string,
): boolean {
  return (
    mark.deletedAt === null &&
    mark.kind === "paid" &&
    mark.billId === billId &&
    mark.month === month
  );
}

function toTransactionMap(
  transactions:
    | readonly BillTransaction[]
    | ReadonlyMap<string, BillTransaction>,
): ReadonlyMap<string, BillTransaction> {
  if ("get" in transactions) {
    return transactions;
  }
  const map = new Map<string, BillTransaction>();
  for (const tx of transactions) {
    map.set(tx.id, tx);
  }
  return map;
}
