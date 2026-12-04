import type { SyncStatus } from "@jars/core";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { queryKeys, useSyncStatusQuery } from "../data/queries";
import {
  type BadgeStatus,
  type SyncBadgeInfo,
  type ToBadgeOptions,
  toBadge,
} from "./sync-badge";
import { onSyncCycle } from "./sync-events";
import { useSyncOnline } from "./use-sync-online";

export { type BadgeStatus, type SyncBadgeInfo, type ToBadgeOptions, toBadge };

export interface UseSyncStatusResult {
  status: SyncStatus | undefined;
  badge: SyncBadgeInfo;
  online: boolean;
  fetchError: boolean;
  isLoading: boolean;
  refetch: () => Promise<unknown>;
}

/**
 * Trạng thái đồng bộ thực dùng chung cho màn Cài đặt, badge màn Tháng và Sidebar.
 * Tự làm mới mỗi 15 giây, ngay sau chu kỳ nền trên Android (`onSyncCycle`), và sau `syncNow`.
 */
export function useSyncStatus(): UseSyncStatusResult {
  const qc = useQueryClient();
  const query = useSyncStatusQuery();
  const online = useSyncOnline();

  useEffect(
    () =>
      onSyncCycle(() => {
        void qc.invalidateQueries({ queryKey: queryKeys.syncStatus });
      }),
    [qc],
  );

  const fetchError = query.isError;
  const badge = toBadge(query.data, { online, fetchError });

  return {
    status: query.data,
    badge,
    online,
    fetchError,
    isLoading: query.isPending,
    refetch: query.refetch,
  };
}
