import type { SyncLogEntry, SyncResult, SyncStatus } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  formatConflictReason,
  formatLogTime,
  formatOriginLabel,
  formatSyncResultToast,
  recentSyncLogs,
  summarizeConflicts,
  toBadge,
} from "./sync-badge";

function makeResult(patch: Partial<SyncResult> = {}): SyncResult {
  return {
    ok: true,
    startedAt: "2026-11-15T01:00:00.000Z",
    pulled: 0,
    pushed: 0,
    conflicts: 0,
    durationMs: 120,
    errorCode: null,
    error: null,
    ...patch,
  };
}

function makeStatus(patch: Partial<SyncStatus> = {}): SyncStatus {
  return {
    configured: true,
    running: false,
    lastSyncAt: "2026-11-15T01:57:00.000Z",
    lastResult: makeResult(),
    recentLogs: [],
    nextAllowedAt: null,
    blockedReason: null,
    conflicts: [],
    ...patch,
  };
}

function makeLog(patch: Partial<SyncLogEntry> = {}): SyncLogEntry {
  return {
    at: "2026-11-15T01:57:00.000Z",
    origin: "web",
    deviceId: "dev-1",
    pulled: 1,
    pushed: 2,
    conflicts: 0,
    durationMs: 100,
    status: "ok",
    error: null,
    ...patch,
  };
}

describe("toBadge", () => {
  it("returns offline Ngoại tuyến when Android is offline even if cached status is synced or running", () => {
    const runningStatus = makeStatus({ running: true });
    expect(toBadge(runningStatus, { online: false })).toEqual({
      status: "offline",
      label: "Ngoại tuyến",
      detail: "Cần có mạng để đồng bộ",
    });
    expect(toBadge(undefined, { online: false })).toEqual({
      status: "offline",
      label: "Ngoại tuyến",
      detail: "Cần có mạng để đồng bộ",
    });
  });

  it("returns offline Mất kết nối máy chủ when fetchError is true", () => {
    expect(toBadge(makeStatus(), { online: true, fetchError: true })).toEqual({
      status: "offline",
      label: "Mất kết nối máy chủ",
      detail: "Không gọi được máy chủ",
    });
  });

  it("prioritizes Android offline over fetchError", () => {
    expect(toBadge(undefined, { online: false, fetchError: true })).toEqual({
      status: "offline",
      label: "Ngoại tuyến",
      detail: "Cần có mạng để đồng bộ",
    });
  });

  it("returns syncing while initial status is undefined", () => {
    expect(toBadge(undefined, { online: true, fetchError: false })).toEqual({
      status: "syncing",
      label: "Đang kiểm tra…",
      detail: undefined,
    });
  });

  it("returns offline Chưa cấu hình đồng bộ when configured is false", () => {
    expect(
      toBadge(makeStatus({ configured: false, lastSyncAt: null })),
    ).toEqual({
      status: "offline",
      label: "Chưa cấu hình đồng bộ",
      detail: undefined,
    });
  });

  it("returns syncing Đang đồng bộ… when running is true", () => {
    expect(
      toBadge(makeStatus({ running: true, blockedReason: "Lỗi cũ" })),
    ).toEqual({
      status: "syncing",
      label: "Đang đồng bộ…",
      detail: "Đang đối chiếu với Google Sheet",
    });
  });

  it("returns error Đã dừng đồng bộ with blockedReason when halted", () => {
    const reason =
      "Không đăng nhập được vào Google Sheets. Kiểm tra khoá truy cập.";
    expect(
      toBadge(
        makeStatus({
          blockedReason: reason,
          lastResult: makeResult({ ok: false, error: "Khác" }),
        }),
      ),
    ).toEqual({
      status: "error",
      label: "Đã dừng đồng bộ",
      detail: reason,
    });
  });

  it("returns error with VN retry time when nextAllowedAt is in the future", () => {
    // 2026-11-15T11:35:00.000Z = 18:35 +07:00
    const nowMs = Date.parse("2026-11-15T11:30:00.000Z");
    const status = makeStatus({
      nextAllowedAt: "2026-11-15T11:35:00.000Z",
      lastResult: makeResult({
        ok: false,
        errorCode: "SYNC_NETWORK",
        error: "Không kết nối được mạng.",
      }),
    });
    expect(toBadge(status, { nowMs })).toEqual({
      status: "error",
      label: "Lỗi đồng bộ",
      detail: "Thử lại lúc 18:35 · Không kết nối được mạng.",
    });
  });

  it("returns error with VN retry time when nextAllowedAt is in the future even if lastResult is null", () => {
    // 2026-11-15T17:05:00.000Z = 00:05 +07:00 next day
    const nowMs = Date.parse("2026-11-15T17:00:00.000Z");
    const status = makeStatus({
      lastResult: null,
      nextAllowedAt: "2026-11-15T17:05:00.000Z",
    });
    expect(toBadge(status, { nowMs })).toEqual({
      status: "error",
      label: "Lỗi đồng bộ",
      detail: "Thử lại lúc 00:05",
    });
  });

  it("returns error with lastResult.error when lastResult failed and nextAllowedAt is in the past", () => {
    const nowMs = Date.parse("2026-11-15T12:00:00.000Z");
    const status = makeStatus({
      nextAllowedAt: "2026-11-15T11:00:00.000Z",
      lastResult: makeResult({
        ok: false,
        errorCode: "SYNC_REMOTE",
        error: "Google Sheets từ chối yêu cầu.",
      }),
    });
    expect(toBadge(status, { nowMs })).toEqual({
      status: "error",
      label: "Lỗi đồng bộ",
      detail: "Google Sheets từ chối yêu cầu.",
    });
  });

  it("returns synced with Lần cuối HH:mm dd/MM in VN timezone when healthy", () => {
    // 2026-11-15T01:57:00.000Z -> 08:57 15/11 VN
    const status = makeStatus({ lastSyncAt: "2026-11-15T01:57:00.000Z" });
    expect(toBadge(status)).toEqual({
      status: "synced",
      label: "Đã đồng bộ",
      detail: "Lần cuối 08:57 15/11",
    });
  });

  it("handles UTC midnight boundary correctly for Lần cuối", () => {
    // 2026-11-15T18:10:00.000Z -> 01:10 16/11 VN
    const status = makeStatus({ lastSyncAt: "2026-11-15T18:10:00.000Z" });
    expect(toBadge(status)).toEqual({
      status: "synced",
      label: "Đã đồng bộ",
      detail: "Lần cuối 01:10 16/11",
    });
  });

  it("returns Chưa đồng bộ lần nào when lastSyncAt is null", () => {
    const status = makeStatus({ lastSyncAt: null, lastResult: null });
    expect(toBadge(status)).toEqual({
      status: "synced",
      label: "Đã đồng bộ",
      detail: "Chưa đồng bộ lần nào",
    });
  });
});

describe("sync-logic helpers", () => {
  it("formats syncNow toast for success and error", () => {
    expect(
      formatSyncResultToast(makeResult({ ok: true, pulled: 3, pushed: 5 })),
    ).toEqual({
      message: "Đã đồng bộ: kéo về 3, đẩy lên 5",
      tone: "success",
    });
    expect(
      formatSyncResultToast(
        makeResult({ ok: false, error: "Cấu trúc Google Sheet không khớp." }),
      ),
    ).toEqual({
      message: "Cấu trúc Google Sheet không khớp.",
      tone: "error",
    });
  });

  it("formats log timestamp in VN timezone and origin label", () => {
    expect(formatLogTime("2026-11-15T01:57:00.000Z")).toBe("15/11 08:57");
    expect(formatOriginLabel("web")).toBe("Web");
    expect(formatOriginLabel("android")).toBe("Android");
    expect(formatOriginLabel("import")).toBe("Nhập file");
  });

  it("summarizes conflicts and translates known reasons", () => {
    expect(summarizeConflicts(undefined)).toEqual({ total: 0, items: [] });
    expect(
      summarizeConflicts([
        { reason: "MALFORMED_REMOTE_ROW", count: 2 },
        { reason: "OTHER_CODE", count: 1 },
        { reason: "EMPTY", count: 0 },
      ]),
    ).toEqual({
      total: 3,
      items: [
        {
          reason: "MALFORMED_REMOTE_ROW",
          label: "Dòng trên Sheet sai định dạng",
          count: 2,
        },
        { reason: "OTHER_CODE", label: "OTHER_CODE", count: 1 },
      ],
    });
    expect(formatConflictReason("MISSING_CATEGORY")).toBe(
      "Giao dịch thiếu danh mục",
    );
  });

  it("slices at most 5 recent logs", () => {
    const logs = Array.from({ length: 8 }, (_, i) =>
      makeLog({ deviceId: `dev-${i}` }),
    );
    expect(recentSyncLogs(logs)).toHaveLength(5);
    expect(recentSyncLogs(logs).map((l) => l.deviceId)).toEqual([
      "dev-0",
      "dev-1",
      "dev-2",
      "dev-3",
      "dev-4",
    ]);
  });
});
