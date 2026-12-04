import type { SyncResult } from "@jars/core";
import { describe, expect, it } from "vitest";
import { emitSyncCycle, onSyncCycle, pulledData } from "./sync-events";

function result(p: Partial<SyncResult>): SyncResult {
  return {
    ok: true,
    startedAt: "2026-11-15T00:00:00.000Z",
    pulled: 0,
    pushed: 0,
    conflicts: 0,
    durationMs: 1,
    errorCode: null,
    error: null,
    ...p,
  };
}

describe("pulledData", () => {
  it("is true only for an ok cycle that pulled rows", () => {
    expect(pulledData(result({ pulled: 2 }))).toBe(true);
    expect(pulledData(result({ pulled: 0, pushed: 3 }))).toBe(false);
    expect(pulledData(result({ ok: false, pulled: 2 }))).toBe(false);
    expect(pulledData(result({ pulled: 2, skipped: "backoff" }))).toBe(false);
  });
});

describe("onSyncCycle", () => {
  it("delivers results until unsubscribed", () => {
    const seen: number[] = [];
    const off = onSyncCycle((r) => seen.push(r.pulled));
    emitSyncCycle(result({ pulled: 1 }));
    off();
    emitSyncCycle(result({ pulled: 2 }));
    expect(seen).toEqual([1]);
  });
});
