import type { JarView } from "@jars/core";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { useDataService } from "../../data/data-provider";
import { queryKeys, useJars } from "../../data/queries";
import {
  flattenOpenJars,
  type JarAssignmentOptions,
  jarDetailTargets,
  mapJarAssignments,
  resolveJarAssignmentOptions,
} from "./jar-assignment-query-logic";

export interface JarAssignmentsData {
  overview: ReturnType<typeof useJars>["data"];
  isPending: boolean;
  /** Mọi hũ đang mở (gồm cả mục tiêu con). */
  openJars: JarView[];
  /** Các hũ chi tiêu (`kind === "spend"`). */
  spendJars: JarView[];
  /** Các hũ mở nhận được giao dịch chi (`spend` + `goal`). */
  selectableExpenseJars: JarView[];
  /** Các hũ mở + mục tiêu đã đóng để hiển thị chip tác động khi sửa giao dịch cũ. */
  impactJars: JarView[];
  /** `categoryId -> jarId` của các danh mục chi đã gán hũ. */
  categoryJarMap: ReadonlyMap<string, string>;
  /** `transactionId -> jarId` của các giao dịch chi đang override hũ. */
  txOverrideMap: ReadonlyMap<string, string>;
}

/**
 * Tổng hợp danh sách hũ đang mở và map `categoryId -> jarId`, `transactionId -> jarId`
 * bằng `useJars` + `useQueries` (`service.getJar`), không cần thêm endpoint mới.
 */
export function useJarAssignments(
  monthOrOpts?: JarAssignmentOptions,
): JarAssignmentsData {
  const { month, includeGoalOverrides } =
    resolveJarAssignmentOptions(monthOrOpts);
  const service = useDataService();
  const jarsQuery = useJars(month);
  const topJars = jarsQuery.data?.jars ?? [];

  const openJars = useMemo(() => flattenOpenJars(topJars), [topJars]);
  const closedGoals = jarsQuery.data?.closedGoals ?? [];

  const detailTargets = useMemo(
    () =>
      includeGoalOverrides
        ? [...jarDetailTargets(openJars, true), ...closedGoals]
        : jarDetailTargets(openJars, false),
    [closedGoals, includeGoalOverrides, openJars],
  );

  const detailQueries = useQueries({
    queries: detailTargets.map((j) => ({
      queryKey: queryKeys.jar(j.id, month ?? null),
      queryFn: () =>
        service.getJar(j.id, month === undefined ? undefined : { month }),
    })),
  });

  const { categoryJarMap, txOverrideMap } = useMemo(
    () => mapJarAssignments(detailQueries.map((q) => q.data)),
    [detailQueries],
  );

  const spendJars = useMemo(
    () => openJars.filter((j) => j.kind === "spend"),
    [openJars],
  );
  const selectableExpenseJars = useMemo(
    () => openJars.filter((j) => j.kind === "spend" || j.kind === "goal"),
    [openJars],
  );
  const impactJars = useMemo(
    () => [...selectableExpenseJars, ...closedGoals],
    [closedGoals, selectableExpenseJars],
  );

  return {
    overview: jarsQuery.data,
    isPending: jarsQuery.isPending,
    openJars,
    spendJars,
    selectableExpenseJars,
    impactJars,
    categoryJarMap,
    txOverrideMap,
  };
}
