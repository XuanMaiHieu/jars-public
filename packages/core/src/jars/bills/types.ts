import type { CategoryType } from "../../domain";

/** Loại đánh dấu của một khoản cố định trong tháng (PRD-07 §3.2). */
export type BillMarkKind = "paid" | "skip";

/** Thông tin tối thiểu của một khoản cố định cho các hàm tính thuần. */
export interface BillRule {
  id: string;
  jarId: string;
  name: string;
  /** Số tiền dự kiến (VND nguyên > 0). */
  amount: number;
  /** Ngày chi trong tháng (1–31; tháng ngắn hơn lùi về cuối tháng). */
  dueDay: number;
  categoryId: string | null;
  /** Tháng bắt đầu hiệu lực (`YYYY-MM`). */
  startMonth: string;
  /** Tháng kết thúc hiệu lực (`YYYY-MM`, bao gồm), hoặc null nếu không hạn. */
  endMonth: string | null;
  deletedAt: string | null;
}

/** Bản ghi đánh dấu `paid` hoặc `skip` của một khoản trong một tháng. */
export interface BillMark {
  id: string;
  billId: string;
  /** Tháng áp dụng (`YYYY-MM`). */
  month: string;
  kind: BillMarkKind;
  transactionId: string | null;
  deletedAt: string | null;
}

/** Giao dịch đầu vào đã kèm hũ hiệu lực (`effectiveJarId`) và ngày giờ VN. */
export interface BillTransaction {
  id: string;
  type: CategoryType;
  /** Số tiền giao dịch (VND nguyên > 0). */
  amount: number;
  /** Ngày phát sinh theo giờ Việt Nam (`YYYY-MM-DD`). */
  date: string;
  categoryId: string;
  effectiveJarId: string | null;
  deletedAt: string | null;
}

/** Kết quả tổng hợp phần đã chi hợp lệ của một khoản cố định trong tháng. */
export interface BillPaidSummary {
  /** Tổng số tiền VND nguyên đã chi hợp lệ. */
  paidAmount: number;
  /** Số giao dịch hợp lệ đã cộng vào `paidAmount`. */
  paidCount: number;
  /** Ngày muộn nhất (`YYYY-MM-DD`) trong các giao dịch hợp lệ, null nếu chưa chi. */
  lastPaidDate: string | null;
  /** Số mark `paid` còn sống nhưng giao dịch đã xoá / đổi hũ / ngoài khoảng hợp lệ. */
  invalidMarkCount: number;
}
