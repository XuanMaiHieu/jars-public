import { type JarsOverview, type JarView, monthOf, nowIso } from "@jars/core";
import { useMemo } from "react";
import { useJars } from "../../data/queries";

/** Map toàn bộ hũ đang mở (kể cả mục tiêu con) và mục tiêu đã đóng theo `id`. */
export function useJarMap() {
  const jarsQuery = useJars();
  const closedGoals = jarsQuery.data?.closedGoals ?? [];
  const map = useMemo(() => {
    const out = new Map<string, JarView>();
    for (const j of jarsQuery.data?.jars ?? []) {
      out.set(j.id, j);
      for (const c of j.children) out.set(c.id, c);
    }
    for (const g of closedGoals) {
      out.set(g.id, g);
    }
    return out;
  }, [jarsQuery.data?.jars, closedGoals]);

  return {
    map,
    closedGoals,
    month: jarsQuery.data?.month ?? monthOf(nowIso()),
  };
}

/** Danh sách id mọi hũ chọn được trên desktop (hũ cha, mục tiêu mở, mục tiêu đã đóng). */
export function allOverviewJarIds(
  overview: JarsOverview | undefined,
): string[] {
  if (!overview) return [];
  return [
    ...overview.jars.flatMap((j) => [j.id, ...j.children.map((c) => c.id)]),
    ...(overview.closedGoals ?? []).map((g) => g.id),
  ];
}
