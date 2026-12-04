import type { Jar } from "../domain/types";

/** Cách một hũ mục tiêu nhận tiền từ hũ mẹ. */
export type GoalFeed =
  | { kind: "percent"; bps: number }
  | { kind: "monthly"; amount: number };

/**
 * Chuyển cặp cột nullable của bản ghi hũ thành một kiểu phân biệt rõ ràng.
 * Dữ liệu đồng bộ cũ hoặc hỏng không có feed hợp lệ trả về null.
 */
export function goalFeedOf(
  jar: Pick<Jar, "kind" | "feedBps" | "feedMonthly">,
): GoalFeed | null {
  if (jar.kind !== "goal") return null;
  if (jar.feedBps !== null && jar.feedMonthly == null) {
    return { kind: "percent", bps: jar.feedBps };
  }
  if (jar.feedMonthly != null && jar.feedBps === null) {
    return { kind: "monthly", amount: jar.feedMonthly };
  }
  return null;
}
