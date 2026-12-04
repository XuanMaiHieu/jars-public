import type { SyncResult } from "@jars/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSyncScheduler, formatCycle } from "./scheduler";

function result(over: Partial<SyncResult> = {}): SyncResult {
  return {
    ok: true,
    startedAt: "2026-01-01T00:00:00.000Z",
    pulled: 0,
    pushed: 0,
    conflicts: 0,
    durationMs: 5,
    errorCode: null,
    error: null,
    ...over,
  };
}

/** Fake runner whose cycles finish only when the test releases them. */
function fakeRunner() {
  const releases: Array<(r?: SyncResult) => void> = [];
  const run = vi.fn(
    () =>
      new Promise<SyncResult>((resolve) => {
        releases.push((r) => resolve(r ?? result()));
      }),
  );
  return {
    run,
    finish: async (r?: SyncResult) => {
      const release = releases.shift();
      if (!release) throw new Error("no cycle in flight");
      release(r);
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

describe("createSyncScheduler", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs once at start without force, then every 60 s", async () => {
    const r = fakeRunner();
    const s = createSyncScheduler({ runner: r, log: () => {} });
    s.start();
    expect(r.run).toHaveBeenCalledTimes(1);
    expect(r.run).toHaveBeenCalledWith();
    await r.finish();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(r.run).toHaveBeenCalledTimes(2);
    await r.finish();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(r.run).toHaveBeenCalledTimes(3);
    await r.finish();
    await s.stop();
  });

  it("debounces writes by 3 s (burst = one cycle)", async () => {
    const r = fakeRunner();
    const s = createSyncScheduler({ runner: r, log: () => {} });
    s.notifyWrite();
    await vi.advanceTimersByTimeAsync(2_000);
    s.notifyWrite();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(r.run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(r.run).toHaveBeenCalledTimes(1);
    await r.finish();
    await vi.advanceTimersByTimeAsync(2_900);
    expect(r.run).toHaveBeenCalledTimes(1);
    await s.stop();
  });

  it("never overlaps: the interval tick during a cycle is dropped", async () => {
    const r = fakeRunner();
    const s = createSyncScheduler({ runner: r, log: () => {} });
    s.start();
    await vi.advanceTimersByTimeAsync(130_000);
    expect(r.run).toHaveBeenCalledTimes(1);
    await r.finish();
    await s.stop();
  });

  it("a write during a cycle schedules exactly one more after it", async () => {
    const r = fakeRunner();
    const s = createSyncScheduler({ runner: r, log: () => {} });
    s.start();
    s.notifyWrite();
    s.notifyWrite();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(r.run).toHaveBeenCalledTimes(1);
    await r.finish();
    expect(r.run).toHaveBeenCalledTimes(2);
    await r.finish();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(r.run).toHaveBeenCalledTimes(2);
    await s.stop();
  });

  it("logs one concise line per cycle, including skip reasons", async () => {
    const lines: string[] = [];
    const r = fakeRunner();
    const s = createSyncScheduler({ runner: r, log: (l) => lines.push(l) });
    s.start();
    await r.finish(
      result({ pulled: 2, pushed: 3, conflicts: 1, durationMs: 40 }),
    );
    await vi.advanceTimersByTimeAsync(60_000);
    await r.finish(result({ ok: false, skipped: "backoff", error: "x" }));
    expect(lines).toEqual([
      "sync: ok pulled=2 pushed=3 conflicts=1 (40ms)",
      "sync: skipped (backoff)",
    ]);
    await s.stop();
  });

  it("formats errors with the code only", () => {
    expect(
      formatCycle(
        result({ ok: false, errorCode: "SYNC_AUTH", error: "secret?" }),
      ),
    ).toBe("sync: error SYNC_AUTH (5ms)");
  });

  it("survives a rejecting runner and keeps the timer alive", async () => {
    const lines: string[] = [];
    const run = vi
      .fn<() => Promise<SyncResult>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue(result());
    const s = createSyncScheduler({
      runner: { run },
      log: (l) => lines.push(l),
    });
    s.start();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(2);
    expect(lines[0]).toBe("sync: error INTERNAL");
    await s.stop();
  });

  it("stop() waits for the in-flight cycle and cancels timers and reruns", async () => {
    const r = fakeRunner();
    const s = createSyncScheduler({ runner: r, log: () => {} });
    s.start();
    s.notifyWrite();
    let stopped = false;
    const p = s.stop().then(() => {
      stopped = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(stopped).toBe(false);
    await r.finish();
    await p;
    expect(stopped).toBe(true);
    await vi.advanceTimersByTimeAsync(200_000);
    s.notifyWrite();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(r.run).toHaveBeenCalledTimes(1);
  });
});
