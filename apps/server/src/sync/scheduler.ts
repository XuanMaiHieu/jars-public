import type { SyncResult } from "@jars/core";

/** The part of `SyncRunner` the scheduler needs (automatic runs: no `force`). */
export interface SchedulerRunner {
  run(opts?: { force?: boolean }): Promise<SyncResult>;
}

export interface SyncSchedulerOptions {
  runner: SchedulerRunner;
  /** Periodic run (sync-protocol §4). Default 60 s. */
  intervalMs?: number;
  /** Quiet time after a write before syncing. Default 3 s. */
  debounceMs?: number;
  /** One concise line per cycle. Default: console.log. */
  log?: (line: string) => void;
}

export interface SyncScheduler {
  /** Runs once now and starts the 60 s timer. */
  start(): void;
  /** A local write happened: sync after the debounce (or right after the running cycle). */
  notifyWrite(): void;
  /** Stops timers and waits for the in-flight cycle. */
  stop(): Promise<void>;
}

/** One log line; contains counts and a skip/error reason only, never secrets. */
export function formatCycle(r: SyncResult): string {
  if (r.skipped) return `sync: skipped (${r.skipped})`;
  if (!r.ok)
    return `sync: error ${r.errorCode ?? "UNKNOWN"} (${r.durationMs}ms)`;
  return `sync: ok pulled=${r.pulled} pushed=${r.pushed} conflicts=${r.conflicts} (${r.durationMs}ms)`;
}

/**
 * Server-side trigger logic (sync-protocol §4): startup, every 60 s, and 3 s
 * after a write. Cycles never overlap; a write that lands during a cycle
 * schedules exactly one more cycle right after it finishes.
 */
export function createSyncScheduler(opts: SyncSchedulerOptions): SyncScheduler {
  const intervalMs = opts.intervalMs ?? 60_000;
  const debounceMs = opts.debounceMs ?? 3_000;
  const log = opts.log ?? ((line: string) => console.log(line));

  let inFlight: Promise<void> | null = null;
  let rerun = false;
  let stopped = false;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let intervalTimer: ReturnType<typeof setInterval> | null = null;

  function clearDebounce(): void {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  }

  function trigger(): void {
    if (stopped || inFlight) return;
    inFlight = (async () => {
      try {
        log(formatCycle(await opts.runner.run()));
      } catch {
        // `run()` should never reject; never let a timer callback throw.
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

  return {
    start() {
      if (stopped || intervalTimer !== null) return;
      intervalTimer = setInterval(trigger, intervalMs);
      intervalTimer.unref?.();
      trigger();
    },
    notifyWrite() {
      if (stopped) return;
      if (inFlight) {
        rerun = true;
        return;
      }
      clearDebounce();
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        trigger();
      }, debounceMs);
      debounceTimer.unref?.();
    },
    async stop() {
      stopped = true;
      clearDebounce();
      if (intervalTimer !== null) clearInterval(intervalTimer);
      intervalTimer = null;
      rerun = false;
      await inFlight;
    },
  };
}
