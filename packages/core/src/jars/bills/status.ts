import type { BillStatus } from "../../domain/jar-plan-views";
import { daysBetween } from "../../loans";

export type { BillStatus };

/** Đầu vào xác định trạng thái một khoản cố định trong tháng (PRD-07 §3.4). */
export interface BillStatusInput {
  amount: number;
  paidAmount: number;
  paidCount: number;
  lastPaidDate: string | null;
  skipped: boolean;
  /** Ngày chi thực tế của tháng (`YYYY-MM-DD`, từ `billDueDate`). */
  dueDate: string;
  /** Ngày hiện tại giờ VN (`YYYY-MM-DD`). */
  today: string;
}

/**
 * Xác định trạng thái một khoản trong tháng theo đúng thứ tự PRD-07 §3.4:
 * Bỏ qua → Chi dư → Đã chi → Chi thiếu → Sắp tới → Quá ngày.
 */
export function billStatus(input: BillStatusInput): BillStatus {
  if (input.skipped) {
    return { kind: "skipped" };
  }
  if (input.paidAmount > input.amount) {
    return {
      kind: "overpaid",
      paidAmount: input.paidAmount,
      overpaidAmount: input.paidAmount - input.amount,
      paidCount: input.paidCount,
      lastPaidDate: input.lastPaidDate,
    };
  }
  if (input.paidAmount === input.amount) {
    return {
      kind: "paid",
      paidAmount: input.paidAmount,
      paidCount: input.paidCount,
      lastPaidDate: input.lastPaidDate,
    };
  }
  if (input.paidAmount > 0) {
    return {
      kind: "underpaid",
      paidAmount: input.paidAmount,
      shortfall: input.amount - input.paidAmount,
      paidCount: input.paidCount,
      lastPaidDate: input.lastPaidDate,
    };
  }
  if (input.today <= input.dueDate) {
    return {
      kind: "upcoming",
      dueDate: input.dueDate,
      daysUntilDue: daysBetween(input.today, input.dueDate),
    };
  }
  return {
    kind: "overdue",
    dueDate: input.dueDate,
    daysOverdue: daysBetween(input.dueDate, input.today),
  };
}
