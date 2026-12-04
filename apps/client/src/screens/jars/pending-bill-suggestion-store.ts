import type { TransactionBillSuggestion } from "@jars/core";
import { useSyncExternalStore } from "react";

export interface PendingBillSuggestionRequest {
  suggestion: TransactionBillSuggestion;
  amount: number;
  jarName?: string | undefined;
}

let currentSuggestion: PendingBillSuggestionRequest | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function requestBillSuggestion(req: PendingBillSuggestionRequest): void {
  currentSuggestion = req;
  notify();
}

export function dismissBillSuggestion(): void {
  if (currentSuggestion === null) return;
  currentSuggestion = null;
  notify();
}

export function usePendingBillSuggestion(): PendingBillSuggestionRequest | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => currentSuggestion,
    () => null,
  );
}
