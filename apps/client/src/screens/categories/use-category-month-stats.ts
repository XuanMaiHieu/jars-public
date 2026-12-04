import { monthOf, nowIso } from "@jars/core";
import { useMemo } from "react";
import { useMonth } from "../../data/queries";
import { type CategoryMonthStat, monthStatsByCategory } from "./category-logic";

/**
 * Số giao dịch + tổng tiền THÁNG HIỆN TẠI theo từng danh mục.
 * Số giao dịch toàn thời gian lấy từ `useCategoryUsage`; hook này chỉ lo cột "Tháng này".
 */
export function useCategoryMonthStats(): {
  month: string;
  stats: Map<string, CategoryMonthStat>;
} {
  const month = monthOf(nowIso());
  const { data } = useMonth(month);
  const stats = useMemo(
    () => monthStatsByCategory(data?.transactions ?? []),
    [data],
  );
  return { month, stats };
}
