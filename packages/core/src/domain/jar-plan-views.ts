import type {
  GoalCycleLine,
  GoalCycleSummary,
  GoalEffectiveStatus,
} from "../jars/goal-cycles/types";
import type { JarBill, JarBillMark } from "./jar-plan-types";

/** Trạng thái phân biệt theo nhãn của khoản cố định trong tháng (PRD-07 §3.4). */
export type BillStatus =
  | { kind: "skipped" }
  | {
      kind: "overpaid";
      paidAmount: number;
      overpaidAmount: number;
      paidCount: number;
      lastPaidDate: string | null;
    }
  | {
      kind: "paid";
      paidAmount: number;
      paidCount: number;
      lastPaidDate: string | null;
    }
  | {
      kind: "underpaid";
      paidAmount: number;
      shortfall: number;
      paidCount: number;
      lastPaidDate: string | null;
    }
  | {
      kind: "upcoming";
      dueDate: string;
      daysUntilDue: number;
    }
  | {
      kind: "overdue";
      dueDate: string;
      daysOverdue: number;
    };

/** Trạng thái tính khi đọc của một khoản cố định trong một tháng (PRD-07 §3.3–§3.4). */
export interface JarBillItemView {
  bill: JarBill;
  /** Tháng đánh giá (`YYYY-MM`): tháng hiện tại hoặc tháng trước chưa đánh dấu. */
  month: string;
  /** `true` nếu là khoản tháng trước chưa đánh dấu (hiện để đánh dấu muộn, không giữ tiền). */
  isPreviousMonth: boolean;
  /** Ngày chi thực tế trong `month` (`YYYY-MM-DD`). */
  dueDate: string;
  paidAmount: number;
  paidCount: number;
  lastPaidDate: string | null;
  /** Số mark `paid` sống nhưng giao dịch đã xoá / đổi hũ / ngoài khoảng hợp lệ. */
  invalidMarkCount: number;
  skipped: boolean;
  /** Còn phải chi trong tháng (`0` nếu bỏ qua hoặc đã chi đủ/dư). */
  remaining: number;
  status: BillStatus;
  /** Các mark sống của `(bill.id, month)` để UI bỏ đánh dấu trực tiếp. */
  marks: JarBillMark[];
  /** `true` nếu khoản có danh mục nhưng danh mục hiện thuộc hũ khác (PRD-07 §6 #7). */
  categoryJarMismatch?: boolean;
}

/** Tổng hợp khoản cố định của một hũ chi tiêu trong tháng hiện tại (PRD-07 §4). */
export interface JarBillsView {
  /** Tháng hiện tại giờ VN (`YYYY-MM`). */
  month: string;
  /** Tổng còn phải chi của các khoản tháng hiện tại. */
  reserved: number;
  /** `jar.balance - reserved` (có thể âm). */
  available: number;
  /** Khoản tháng hiện tại + khoản tháng trước chưa đánh dấu. */
  items: JarBillItemView[];
}

/** Một giao dịch ứng viên khớp cho khoản cố định (PRD-07 §3.5). */
export interface BillCandidateView {
  transactionId: string;
  occurredAt: string;
  /** Ngày giờ VN (`YYYY-MM-DD`). */
  date: string;
  amount: number;
  note: string | null;
  categoryId: string;
  categoryName: string;
  sameCategory: boolean;
  amountDiff: number;
  daysDiff: number;
  assignedBillId: string | null;
  assignedBillName: string | null;
  assignedMonth: string | null;
}

/** Gợi ý khoản cố định ngay sau khi lưu một giao dịch chi (PRD-07 §3.5 #1). */
export interface TransactionBillSuggestion {
  transactionId: string;
  jarId: string;
  /** Tháng VN của giao dịch (`YYYY-MM`). */
  month: string;
  primary: JarBill;
  others: JarBill[];
}

/** Tổng hợp kỳ và trạng thái hiệu lực của một hũ mục tiêu (PRD-08 §2.5–§2.6, §4). */
export interface GoalCyclesView extends GoalCycleSummary {
  /** Mốc kỳ hiện tại (`cycleStart ?? startDate`). */
  cycleStart: string;
  /** Trạng thái hiệu lực 6 bậc theo PRD-08 §2.6. */
  effectiveStatus: GoalEffectiveStatus;
  /** Có ít nhất một kỳ có chi dư (`spentExcess > 0`). */
  hasExcess: boolean;
  /** Các kỳ quá hạn chưa chi đủ. */
  overdueCycles: GoalCycleLine[];
  /** Các kỳ đã bỏ qua có hiệu lực. */
  skippedCycles: GoalCycleLine[];
  /** Các kỳ tương lai đã chi trước. */
  prepaidCycles: GoalCycleLine[];
}
