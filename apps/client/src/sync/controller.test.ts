import type { SyncResult } from "@jars/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSyncController, formatCycle } from "./controller";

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

function setup() {
  const releases: Array<() => void> = [];
  const run = vi.fn(
    () =>
      new Promise<SyncResult>((resolve) => {
        releases.push(() => resolve(result()));
      }),
  );
  const lines: string[] = [];
  const c = createSyncController({ run, log: (l) => lines.push(l) });
  const finish = async () => {
    const r = releases.shift();
    if (!r) throw new Error("no cycle in flight");
    r();
    await vi.advanceTimersByTimeAsync(0);
  };
  return { c, run, finish, lines };
}

describe("createSyncController", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("syncs at start when foreground and online, then every 60 s", async () => {
    const { c, run, finish } = setup();
    c.start({ online: true, foreground: true });
    expect(run).toHaveBeenCalledTimes(1);
    await finish();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(2);
    await finish();
    await c.stop();
  });

  it("does not call anything while offline (start, writes, interval)", async () => {
    const { c, run } = setup();
    c.start({ online: false, foreground: true });
    c.notifyWrite();
    await vi.advanceTimersByTimeAsync(180_000);
    expect(run).not.toHaveBeenCalled();
    expect(c.getOnline()).toBe(false);
    await c.stop();
  });

  it("syncs when the network comes back and notifies subscribers", async () => {
    const { c, run, finish } = setup();
    const onChange = vi.fn();
    c.subscribe(onChange);
    c.start({ online: false, foreground: true });
    c.setOnline(true);
    expect(run).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    await finish();
    c.setOnline(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(2);
    await finish();
    c.setOnline(false);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(run).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenCalledTimes(2);
    await c.stop();
  });

  it("stops the 60 s timer in the background and syncs on return to foreground", async () => {
    const { c, run, finish } = setup();
    c.start({ online: true, foreground: true });
    await finish();
    c.setForeground(false);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(run).toHaveBeenCalledTimes(1);
    c.setForeground(true);
    expect(run).toHaveBeenCalledTimes(2);
    await finish();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(3);
    await finish();
    await c.stop();
  });

  it("debounces writes by 3 s", async () => {
    const { c, run, finish } = setup();
    c.start({ online: true, foreground: true });
    await finish();
    c.notifyWrite();
    await vi.advanceTimersByTimeAsync(2_000);
    c.notifyWrite();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(2);
    await finish();
    await c.stop();
  });

  it("never overlaps; a write mid-cycle gives exactly one more cycle", async () => {
    const { c, run, finish } = setup();
    c.start({ online: true, foreground: true });
    c.notifyWrite();
    c.notifyWrite();
    await vi.advanceTimersByTimeAsync(130_000);
    expect(run).toHaveBeenCalledTimes(1);
    await finish();
    expect(run).toHaveBeenCalledTimes(2);
    await finish();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(2);
    await c.stop();
  });

  it("ignores everything before start and after stop", async () => {
    const { c, run, finish } = setup();
    c.notifyWrite();
    c.setOnline(true);
    c.setForeground(true);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(run).not.toHaveBeenCalled();
    c.start({ online: true, foreground: true });
    await finish();
    await c.stop();
    c.setOnline(false);
    c.setOnline(true);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("formats cycle lines without secrets", () => {
    expect(formatCycle(result({ pulled: 1, pushed: 2, conflicts: 3 }))).toBe(
      "sync: ok pulled=1 pushed=2 conflicts=3",
    );
    expect(formatCycle(result({ skipped: "halted" }))).toBe(
      "sync: skipped (halted)",
    );
    expect(
      formatCycle(result({ ok: false, errorCode: "SYNC_AUTH", error: "x" })),
    ).toBe("sync: error SYNC_AUTH");
  });
});
