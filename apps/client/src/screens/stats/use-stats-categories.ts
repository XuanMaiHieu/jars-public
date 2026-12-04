import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useDataService } from "../../data/data-provider";
import type { TopCategoryRef } from "./stats-logic";

/**
 * Mọi danh mục (gồm đã xoá) theo id, để "Chi nhiều nhất" vẫn hiện tên/màu khi
 * danh mục bị xoá (FR-12). Key nằm trong họ `["categories", …]` nên
 * `invalidateAll` làm tươi lại.
 */
export function useStatsCategories(): ReadonlyMap<string, TopCategoryRef> {
  const service = useDataService();
  const { data } = useQuery({
    queryKey: ["categories", "stats-all"] as const,
    queryFn: () => service.listCategories({ includeDeleted: true }),
  });
  return useMemo(
    () =>
      new Map(
        (data ?? []).map((c) => [
          c.id,
          { name: c.name, icon: c.icon, color: c.color },
        ]),
      ),
    [data],
  );
}
