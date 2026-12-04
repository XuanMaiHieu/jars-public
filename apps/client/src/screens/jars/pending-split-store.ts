import { useSyncExternalStore } from "react";

export interface PendingIncomeSplitRequest {
  txId: string;
  categoryName?: string | undefined;
  amount?: number | undefined;
  isResplit?: boolean | undefined;
}

let currentRequest: PendingIncomeSplitRequest | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const l of listeners) l();
}

export function requestIncomeSplit(req: PendingIncomeSplitRequest): void {
  currentRequest = req;
  notify();
}

export function dismissIncomeSplit(): void {
  if (currentRequest === null) return;
  currentRequest = null;
  notify();
}

export function usePendingIncomeSplit(): PendingIncomeSplitRequest | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => currentRequest,
    () => null,
  );
}
