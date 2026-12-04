import { daysBetween } from "../../loans";
import {
  billCandidateDateRange,
  billDueDate,
  isBillActiveInMonth,
} from "./month";
import { computeBillPaid, isBillTransactionEligible } from "./paid";
import { isBillSkipped } from "./reserve";
import type { BillMark, BillRule, BillTransaction } from "./types";

/** Đầu vào tìm ứng viên giao dịch khớp cho một khoản trong tháng `month`. */
export interface BillCandidatesInput {
  bill: Pick<BillRule, "id" | "jarId" | "amount" | "dueDay" | "categoryId">;
  month: string;
  transactions: readonly BillTransaction[];
  marks: readonly BillMark[];
  /** Lọc `tx.date >= jarStartDate` (cùng điều kiện với đã chi). */
  jarStartDate: string;
  /** Lọc `tx.date <= today` (loại giao dịch tương lai, cùng điều kiện với đã chi). */
  today: string;
}

/** Một giao dịch ứng viên đã chấm điểm để khớp với khoản cố định. */
export interface BillCandidate {
  transactionId: string;
  sameCategory: boolean;
  amountDiff: number;
  daysDiff: number;
  /** Id khoản cố định đang gắn giao dịch này (nếu đang có mark `paid` sống), hoặc null. */
  assignedBillId: string | null;
  /** Tháng của mark `paid` sống đang gắn giao dịch này, hoặc null. */
  assignedMonth: string | null;
}

/** Đầu vào gợi ý khoản cố định ngay sau khi lưu một giao dịch chi (PRD-07 §3.5 #1). */
export interface SuggestBillForExpenseInput {
  transaction: BillTransaction;
  /** Tháng xét gợi ý (`YYYY-MM`, thường là tháng của giao dịch theo giờ VN). */
  month: string;
  jarStartDate: string;
  today: string;
  bills: readonly BillRule[];
  marks: readonly BillMark[];
  transactions: readonly BillTransaction[];
}

/** Kết quả gợi ý khoản cố định sau khi lưu chi. */
export interface ExpenseBillSuggestion {
  /** Khoản phù hợp nhất (cùng danh mục, chưa chi tháng này, chênh số tiền nhỏ nhất). */
  primary: BillRule;
  /** Các khoản khác cùng danh mục cũng chưa chi tháng này, xếp theo độ khớp. */
  others: readonly BillRule[];
}

interface ScoredBill {
  bill: BillRule;
  amountDiff: number;
  daysDiff: number;
}

/**
 * Danh sách ứng viên khớp cho khoản `bill` trong tháng `month` (PRD-07 §3.5):
 * giao dịch chi còn sống thuộc hũ của khoản, ngày trong `month` hoặc 7 ngày đầu `month + 1`,
 * bỏ giao dịch đã gắn chính `(bill, month)`. Giao dịch đang gắn khoản/tháng khác vẫn hiện
 * kèm `assignedBillId`.
 * Xếp hạng: cùng danh mục → chênh số tiền nhỏ → gần ngày chi → id.
 */
export function billMatchCandidates(
  input: BillCandidatesInput,
): BillCandidate[] {
  const { bill, month, transactions, marks, jarStartDate, today } = input;
  const range = billCandidateDateRange(month);
  const dueDate = billDueDate(month, bill.dueDay);
  const livePaidByTx = indexLivePaidMarks(marks);
  const candidates: BillCandidate[] = [];

  for (const tx of transactions) {
    if (!isCandidateTransaction(tx, bill.jarId, range, jarStartDate, today)) {
      continue;
    }
    const existing = livePaidByTx.get(tx.id);
    if (
      existing !== undefined &&
      existing.billId === bill.id &&
      existing.month === month
    ) {
      continue;
    }

    candidates.push({
      transactionId: tx.id,
      sameCategory:
        bill.categoryId !== null && tx.categoryId === bill.categoryId,
      amountDiff: Math.abs(tx.amount - bill.amount),
      daysDiff: Math.abs(daysBetween(dueDate, tx.date)),
      assignedBillId: existing?.billId ?? null,
      assignedMonth: existing?.month ?? null,
    });
  }

  candidates.sort(compareCandidates);
  return candidates;
}

/**
 * Gợi ý khoản cố định sau khi lưu một khoản chi (PRD-07 §3.5 #1):
 * chọn các khoản đang hiệu lực cùng hũ, cùng danh mục, chưa chi đủ (kể cả chi thiếu) và chưa bỏ qua trong `month`
 * (caller truyền `month` = tháng VN của giao dịch);
 * ưu tiên chênh số tiền nhỏ nhất → gần ngày chi → id. Trả `null` nếu không có khoản phù hợp.
 */
export function suggestBillForExpense(
  input: SuggestBillForExpenseInput,
): ExpenseBillSuggestion | null {
  const { transaction, jarStartDate, today, marks } = input;
  if (transaction.effectiveJarId === null) return null;
  if (
    !isBillTransactionEligible(
      transaction,
      transaction.effectiveJarId,
      jarStartDate,
      today,
    )
  ) {
    return null;
  }
  if (indexLivePaidMarks(marks).has(transaction.id)) return null;

  const eligible = scoreEligibleBills(input, transaction.effectiveJarId);
  if (eligible.length === 0) return null;
  eligible.sort(compareSuggestedBills);

  const [first, ...rest] = eligible;
  if (first === undefined) return null;
  return {
    primary: first.bill,
    others: rest.map((entry) => entry.bill),
  };
}

function scoreEligibleBills(
  input: SuggestBillForExpenseInput,
  jarId: string,
): ScoredBill[] {
  const {
    transaction,
    month,
    jarStartDate,
    today,
    bills,
    marks,
    transactions,
  } = input;
  const txById = new Map<string, BillTransaction>();
  for (const tx of transactions) {
    txById.set(tx.id, tx);
  }

  const eligible: ScoredBill[] = [];
  for (const bill of bills) {
    if (bill.jarId !== jarId) continue;
    if (!isBillActiveInMonth(bill, month)) continue;
    if (
      bill.categoryId === null ||
      bill.categoryId !== transaction.categoryId
    ) {
      continue;
    }
    const paid = computeBillPaid(
      bill,
      month,
      jarStartDate,
      today,
      marks,
      txById,
    );
    if (paid.paidAmount >= bill.amount) continue;
    if (isBillSkipped(bill.id, month, paid.paidAmount, marks)) continue;

    const dueDate = billDueDate(month, bill.dueDay);
    eligible.push({
      bill,
      amountDiff: Math.abs(bill.amount - transaction.amount),
      daysDiff: Math.abs(daysBetween(dueDate, transaction.date)),
    });
  }
  return eligible;
}

function indexLivePaidMarks(marks: readonly BillMark[]): Map<string, BillMark> {
  const map = new Map<string, BillMark>();
  for (const mark of marks) {
    if (
      mark.deletedAt === null &&
      mark.kind === "paid" &&
      mark.transactionId !== null
    ) {
      map.set(mark.transactionId, mark);
    }
  }
  return map;
}

function isCandidateTransaction(
  tx: BillTransaction,
  jarId: string,
  range: { start: string; end: string },
  jarStartDate: string,
  today: string,
): boolean {
  if (tx.deletedAt !== null) return false;
  if (tx.type !== "expense") return false;
  if (tx.effectiveJarId !== jarId) return false;
  if (tx.date < range.start || tx.date > range.end) return false;
  if (tx.date < jarStartDate) return false;
  if (tx.date > today) return false;
  return true;
}

function compareCandidates(a: BillCandidate, b: BillCandidate): number {
  if (a.sameCategory !== b.sameCategory) {
    return a.sameCategory ? -1 : 1;
  }
  if (a.amountDiff !== b.amountDiff) {
    return a.amountDiff - b.amountDiff;
  }
  if (a.daysDiff !== b.daysDiff) {
    return a.daysDiff - b.daysDiff;
  }
  return compareAscii(a.transactionId, b.transactionId);
}

function compareSuggestedBills(a: ScoredBill, b: ScoredBill): number {
  if (a.amountDiff !== b.amountDiff) {
    return a.amountDiff - b.amountDiff;
  }
  if (a.daysDiff !== b.daysDiff) {
    return a.daysDiff - b.daysDiff;
  }
  return compareAscii(a.bill.id, b.bill.id);
}

function compareAscii(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
