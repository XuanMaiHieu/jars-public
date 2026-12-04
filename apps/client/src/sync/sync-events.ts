import type { SyncResult } from "@jars/core";

type Listener = (r: SyncResult) => void;
const listeners = new Set<Listener>();

/** Result of every foreground sync cycle (native). Returns an unsubscribe. */
export function onSyncCycle(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function emitSyncCycle(r: SyncResult): void {
  for (const l of listeners) l(r);
}

/** A cycle that pulled rows from the sheet changed local data: queries are stale. */
export function pulledData(r: SyncResult): boolean {
  return r.ok && !r.skipped && r.pulled > 0;
}
