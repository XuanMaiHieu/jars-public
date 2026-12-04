export type StatsPeriod = "week" | "month" | "year";

export interface StatsQuery {
  period: StatsPeriod;
  /** `YYYY-MM-DD` (giờ VN): kỳ cần xem là kỳ chứa ngày này. */
  anchor: string;
}

/** `key` = `YYYY-MM-DD` (tuần/tháng) hoặc `YYYY-MM` (năm). */
export interface StatsBucket {
  key: string;
  income: number;
  expense: number;
}

export interface StatsTotals {
  income: number;
  expense: number;
  incomeCount: number;
  expenseCount: number;
}

export interface StatsTopExpense {
  categoryId: string;
  amount: number;
  count: number;
}

export interface StatsResult {
  /** Ngày đầu / cuối của kỳ (gồm cả hai đầu), `YYYY-MM-DD`. */
  range: { from: string; to: string };
  buckets: StatsBucket[];
  /** Kỳ liền trước (tuần/tháng/năm trước); độ dài có thể khác `buckets`. */
  prevBuckets: StatsBucket[];
  totals: StatsTotals;
  /**
   * Tổng kỳ trước tính tới cùng vị trí "hôm nay" (bucket thứ N). Kỳ đã qua:
   * cả kỳ trước. Kỳ chưa bắt đầu: 0.
   */
  prevTotalsSamePoint: { income: number; expense: number };
  /** Chỉ số bucket của hôm nay; `null` khi hôm nay không thuộc kỳ. */
  todayIndex: number | null;
  /** Giảm dần theo số tiền, tối đa 8. */
  topExpense: StatsTopExpense[];
}
