import type { PriceFetcher } from "./fetcher";

export function msUntilNext1700(now: Date): number {
  const shifted = new Date(now.getTime() + 7 * 60 * 60_000);
  const target =
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
      17,
    ) -
    7 * 60 * 60_000;
  return target > now.getTime()
    ? target - now.getTime()
    : target + 24 * 60 * 60_000 - now.getTime();
}

export function startDailyPriceJob(options: {
  fetcher?: PriceFetcher;
  refresh?: () => Promise<unknown>;
  ensureBackfill?: () => Promise<void>;
  now: () => Date;
  setTimeout: (
    callback: () => void,
    ms: number,
  ) => ReturnType<typeof setTimeout>;
  clearTimeout: (timer: ReturnType<typeof setTimeout>) => void;
}): { stop(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const schedule = (): void => {
    if (stopped) return;
    timer = options.setTimeout(() => {
      void (async () => {
        if (options.refresh) await options.refresh();
        else await options.fetcher?.getQuotes({ force: true });
        await options.ensureBackfill?.();
      })().finally(schedule);
    }, msUntilNext1700(options.now()));
  };
  schedule();
  return {
    stop: () => {
      stopped = true;
      if (timer !== undefined) options.clearTimeout(timer);
    },
  };
}
