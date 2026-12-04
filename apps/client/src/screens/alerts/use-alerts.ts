import { useCallback, useMemo, useState } from "react";
import { useJars, useLoans, useUnallocatedIncome } from "../../data/queries";
import { todayVn } from "../stats/stats-logic";
import {
  type AlertItem,
  collectAlerts,
  snooze,
  splitVisible,
  unsnooze,
} from "./alerts-logic";
import { updateSnooze, useSnoozeMap } from "./snooze-store";

/**
 * Cảnh báo hiện có: hũ âm / sắp hết / mục tiêu trễ / thu nhập chưa chia > 3 ngày +
 * khoản mượn `due_soon`/`overdue`, trừ các mục đã ẩn.
 */
export function useAlerts() {
  const [today] = useState(() => todayVn());
  const jars = useJars();
  const unalloc = useUnallocatedIncome();
  const loans = useLoans();
  const map = useSnoozeMap(today);

  const all = useMemo(
    () =>
      collectAlerts({
        jars: jars.data?.jars ?? [],
        unallocatedIncome: unalloc.data ?? [],
        loans: loans.data ?? [],
        today,
      }),
    [jars.data?.jars, unalloc.data, loans.data, today],
  );
  const { visible, hidden } = useMemo(
    () => splitVisible(all, map, today),
    [all, map, today],
  );

  const hide = useCallback(
    (item: AlertItem) => updateSnooze((m) => snooze(m, item)),
    [],
  );
  const restoreAll = useCallback(
    () => updateSnooze((m) => unsnooze(m, hidden)),
    [hidden],
  );

  return {
    visible,
    hidden,
    count: visible.length,
    hide,
    restoreAll,
    isPending: jars.isPending || loans.isPending,
    isError: jars.isError && loans.isError,
    error: jars.error ?? loans.error,
    refetch: () => {
      void jars.refetch();
      void unalloc.refetch();
      void loans.refetch();
    },
  };
}
