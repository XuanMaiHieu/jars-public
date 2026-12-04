import { isBillActiveInMonth } from "./month";
import { computeBillPaid } from "./paid";
import type {
  BillMark,
  BillPaidSummary,
  BillRule,
  BillTransaction,
} from "./types";

/** Đầu vào tính số đang giữ và còn tiêu được của một hũ trong tháng hiện tại. */
export interface JarBillReserveInput {
  jarId: string;
  /** `YYYY-MM-DD`: giao dịch trước ngày này không tính vào hũ. */
  jarStartDate: string;
  /** Số dư hiện tại của hũ (VND nguyên, có thể âm). */
  jarBalance: number;
  /** Tháng hiện tại theo giờ Việt Nam (`YYYY-MM`). */
  month: string;
  /** Ngày hiện tại theo giờ Việt Nam (`YYYY-MM-DD`). */
  today: string;
  bills: readonly BillRule[];
  marks: readonly BillMark[];
  transactions: readonly BillTransaction[];
}

/** Kết quả giữ tiền cho từng khoản cố định đang hiệu lực trong tháng. */
export interface BillReserveItem extends BillPaidSummary {
  billId: string;
  amount: number;
  skipped: boolean;
  /** Còn phải chi trong tháng (`0` nếu bỏ qua hoặc đã chi đủ/dư). */
  remaining: number;
}

/** Tổng hợp giữ tiền của một hũ theo PRD-07 §3.3. */
export interface JarBillReserveResult {
  /** Tổng `còn phải chi(b)` của mọi khoản đang hiệu lực thuộc hũ trong tháng. */
  reserved: number;
  /** `jarBalance - reserved` (có thể âm). */
  available: number;
  items: readonly BillReserveItem[];
}

/**
 * `skip` hiệu lực của khoản trong tháng: có mark `skip(b, M)` sống và `paidAmount === 0`.
 * Khi có cả `paid` và `skip` cùng tháng, `paid` thắng `skip` (PRD-07 §3.2, §3.3).
 */
export function isBillSkipped(
  billId: string,
  month: string,
  paidAmount: number,
  marks: readonly BillMark[],
): boolean {
  if (paidAmount > 0) return false;
  return marks.some(
    (m) =>
      m.deletedAt === null &&
      m.kind === "skip" &&
      m.billId === billId &&
      m.month === month,
  );
}

/** `còn phải chi(b) = skip hiệu lực ? 0 : max(0, amount - paidAmount)` (PRD-07 §3.3). */
export function billRemaining(
  billAmount: number,
  paidAmount: number,
  skipped: boolean,
): number {
  if (skipped) return 0;
  return Math.max(0, billAmount - paidAmount);
}

/** Tính `đang giữ(J)` và `còn tiêu được(J)` của hũ trong tháng hiện tại (PRD-07 §3.3). */
export function jarBillReserve(
  input: JarBillReserveInput,
): JarBillReserveResult {
  const txById = new Map<string, BillTransaction>();
  for (const tx of input.transactions) {
    txById.set(tx.id, tx);
  }

  const items: BillReserveItem[] = [];
  let reserved = 0;

  for (const bill of input.bills) {
    if (bill.jarId !== input.jarId) continue;
    if (!isBillActiveInMonth(bill, input.month)) continue;

    const paid = computeBillPaid(
      bill,
      input.month,
      input.jarStartDate,
      input.today,
      input.marks,
      txById,
    );
    const skipped = isBillSkipped(
      bill.id,
      input.month,
      paid.paidAmount,
      input.marks,
    );
    const remaining = billRemaining(bill.amount, paid.paidAmount, skipped);

    reserved += remaining;
    items.push({
      billId: bill.id,
      amount: bill.amount,
      ...paid,
      skipped,
      remaining,
    });
  }

  return {
    reserved,
    available: input.jarBalance - reserved,
    items,
  };
}
