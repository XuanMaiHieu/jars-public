import type { SyncResult } from "@jars/core";

/**
 * Pure trigger logic of the Android foreground sync (sync-protocol §4):
 * start-up, back to foreground, 3 s after a local write, every 60 s while the
 * app is in the foreground AND online. Offline: no call at all. Cycles never
 * overlap; a write during a cycle schedules one more right after it.
 * No React Native imports, so it is unit-tested with fake timers.
 */
export interface SyncControllerOptions {
  /** One automatic cycle (NO `force`: backoff / halt apply). */
  run: () => Promise<SyncResult>;
  intervalMs?: number;
  debounceMs?: number;
  log?: (line: string) => void;
  /** Raw result of every cycle that ran (also skipped / failed). */
  onResult?: (r: SyncResult) => void;
}

export interface SyncController {
  /** App process came up: sets the initial state and syncs once if allowed. */
  start(state: { online: boolean; foreground: boolean }): void;
  setOnline(online: boolean): void;
  setForeground(foreground: boolean): void;
  /** A local write happened. */
  notifyWrite(): void;
  getOnline(): boolean;
  /** Notified when `online` changes (for the UI). Returns an unsubscribe. */
  subscribe(listener: () => void): () => void;
  stop(): Promise<void>;
}

export function formatCycle(r: SyncResult): string {
  if (r.skipped) return `sync: skipped (${r.skipped})`;
  if (!r.ok) return `sync: error ${r.errorCode ?? "UNKNOWN"}`;
  return `sync: ok pulled=${r.pulled} pushed=${r.pushed} conflicts=${r.conflicts}`;
}

export function createSyncController(
  opts: SyncControllerOptions,
): SyncController {
  const intervalMs = opts.intervalMs ?? 60_000;
  const debounceMs = opts.debounceMs ?? 3_000;
  const log = opts.log ?? ((line: string) => console.log(line));

  let online = false;
  let foreground = false;
  let started = false;
  let stopped = false;
  let inFlight: Promise<void> | null = null;
  let rerun = false;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let intervalTimer: ReturnType<typeof setInterval> | null = null;
  const listeners = new Set<() => void>();

  const clearDebounce = () => {
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = null;
  };

  function trigger(): void {
    if (stopped || !online || inFlight) return;
    inFlight = (async () => {
      try {
        const r = await opts.run();
        log(formatCycle(r));
        opts.onResult?.(r);
      } catch {
        log("sync: error INTERNAL");
      }
    })().finally(() => {
      inFlight = null;
      if (rerun && !stopped) {
        rerun = false;
        trigger();
      }
    });
  }

  /** The 60 s timer exists exactly while foreground AND online. */
  function syncTimers(): void {
    const want = started && !stopped && foreground && online;
    if (want && intervalTimer === null) {
      intervalTimer = setInterval(trigger, intervalMs);
    } else if (!want && intervalTimer !== null) {
      clearInterval(intervalTimer);
      intervalTimer = null;
    }
  }

  return {
    start(state) {
      if (started || stopped) return;
      started = true;
      online = state.online;
      foreground = state.foreground;
      syncTimers();
      if (foreground) trigger();
    },
    setOnline(next) {
      if (next === online) return;
      online = next;
      for (const l of listeners) l();
      syncTimers();
      if (started && online) trigger();
    },
    setForeground(next) {
      if (next === foreground) return;
      foreground = next;
      syncTimers();
      if (started && foreground) trigger();
    },
    notifyWrite() {
      if (!started || stopped) return;
      if (inFlight) {
        rerun = true;
        return;
      }
      clearDebounce();
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        trigger();
      }, debounceMs);
    },
    getOnline: () => online,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async stop() {
      stopped = true;
      clearDebounce();
      rerun = false;
      syncTimers();
      await inFlight;
    },
  };
}
