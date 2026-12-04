import type { Category } from "@jars/core";
import { useQuery } from "@tanstack/react-query";
import { useDataService } from "../../data/data-provider";
import { queryKeys, useCategoryUsage } from "../../data/queries";

/**
 * Mọi danh mục kể cả đã xoá (chip lọc / sheet Danh mục cần tên của danh mục đã xoá
 * mà giao dịch cũ còn dùng). Cùng họ khoá `["categories", ...]` nên mọi ghi dữ liệu
 * đều làm mới nó.
 */
export function useSearchCategories(): {
  categories: Category[];
  usage: Map<string, number>;
} {
  const service = useDataService();
  const cats = useQuery({
    queryKey: [...queryKeys.categories, "with-deleted"],
    queryFn: () => service.listCategories({ includeDeleted: true }),
  });
  const usage = useCategoryUsage();
  return { categories: cats.data ?? [], usage: usage.data ?? new Map() };
}
