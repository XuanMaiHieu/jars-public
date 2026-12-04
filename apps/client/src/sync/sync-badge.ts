import {
  formatVnDate,
  type Origin,
  type SyncConflictCount,
  type SyncLogEntry,
  type SyncResult,
  type SyncStatus,
} from "@jars/core";

export type BadgeStatus = "synced" | "syncing" | "error" | "offline";

export interface SyncBadgeInfo {
  status: BadgeStatus;
  label: string;
  detail: string | undefined;
}

export interface ToBadgeOptions {
  online?: boolean | undefined;
  fetchError?: boolean | undefined;
  nowMs?: number | undefined;
}

function safeVnTime(iso: string): string | null {
  try {
    return formatVnDate(iso, "time");
  } catch {
    return null;
  }
}

function safeVnDayMonth(iso: string): string | null {
  try {
    return formatVnDate(iso, "short").slice(0, 5);
  } catch {
    return null;
  }
}

function formatLastSyncDetail(lastSyncAt: string | null): string {
  if (!lastSyncAt) return "Chưa đồng bộ lần nào";
  const time = safeVnTime(lastSyncAt);
  const dayMonth = safeVnDayMonth(lastSyncAt);
  if (!time || !dayMonth) return "Chưa đồng bộ lần nào";
  return `Lần cuối ${time} ${dayMonth}`;
}

function futureRetryTime(
  nextAllowedAt: string | null | undefined,
  nowMs: number,
): string | null {
  if (!nextAllowedAt) return null;
  const targetMs = Date.parse(nextAllowedAt);
  if (!Number.isFinite(targetMs) || targetMs <= nowMs) return null;
  return safeVnTime(nextAllowedAt);
}

/**
 * Chuyển `SyncStatus` + trạng thái mạng/fetch sang dữ liệu huy hiệu tiếng Việt
 * dùng chung cho màn Cài đặt, màn Tháng và Sidebar.
 */
export function toBadge(
  status: SyncStatus | undefined,
  opts: ToBadgeOptions = {},
): SyncBadgeInfo {
  if (opts.online === false) {
    return {
      status: "offline",
      label: "Ngoại tuyến",
      detail: "Cần có mạng để đồng bộ",
    };
  }
  if (opts.fetchError) {
    return {
      status: "offline",
      label: "Mất kết nối máy chủ",
      detail: "Không gọi được máy chủ",
    };
  }
  if (!status) {
    return {
      status: "syncing",
      label: "Đang kiểm tra…",
      detail: undefined,
    };
  }
  if (!status.configured) {
    return {
      status: "offline",
      label: "Chưa cấu hình đồng bộ",
      detail: undefined,
    };
  }
  if (status.running) {
    return {
      status: "syncing",
      label: "Đang đồng bộ…",
      detail: "Đang đối chiếu với Google Sheet",
    };
  }
  if (status.blockedReason) {
    return {
      status: "error",
      label: "Đã dừng đồng bộ",
      detail: status.blockedReason,
    };
  }

  const nowMs = opts.nowMs ?? Date.now();
  const retryTime = futureRetryTime(status.nextAllowedAt, nowMs);
  const lastFailed = status.lastResult?.ok === false;

  if (lastFailed || retryTime !== null) {
    const errMsg = lastFailed ? status.lastResult?.error : null;
    let detail: string;
    if (retryTime && errMsg) {
      detail = `Thử lại lúc ${retryTime} · ${errMsg}`;
    } else if (retryTime) {
      detail = `Thử lại lúc ${retryTime}`;
    } else if (errMsg) {
      detail = errMsg;
    } else {
      detail = "Đồng bộ thất bại";
    }
    return {
      status: "error",
      label: "Lỗi đồng bộ",
      detail,
    };
  }

  return {
    status: "synced",
    label: "Đã đồng bộ",
    detail: formatLastSyncDetail(status.lastSyncAt),
  };
}

export function formatSyncResultToast(result: SyncResult): {
  message: string;
  tone: "success" | "error";
} {
  if (result.ok) {
    return {
      message: `Đã đồng bộ: kéo về ${result.pulled}, đẩy lên ${result.pushed}`,
      tone: "success",
    };
  }
  return {
    message: result.error ?? "Đồng bộ thất bại.",
    tone: "error",
  };
}

export function formatLogTime(iso: string): string {
  const dayMonth = safeVnDayMonth(iso);
  const time = safeVnTime(iso);
  if (!dayMonth || !time) return iso;
  return `${dayMonth} ${time}`;
}

const ORIGIN_LABELS: Record<Origin, string> = {
  web: "Web",
  android: "Android",
  import: "Nhập file",
};

export function formatOriginLabel(origin: Origin): string {
  return ORIGIN_LABELS[origin];
}

const CONFLICT_LABELS: Record<string, string> = {
  MALFORMED_REMOTE_ROW: "Dòng trên Sheet sai định dạng",
  MISSING_CATEGORY: "Giao dịch thiếu danh mục",
  TIE_DIFFERENT_CONTENT: "Trùng thời điểm sửa (ưu tiên Sheet)",
  DUPLICATE_CATEGORY_NAME_MERGED: "Gộp danh mục trùng tên",
  DUPLICATE_CATEGORY_NAME_RENAMED: "Đổi tên danh mục trùng khác loại",
  DUPLICATE_REMOTE_ID: "Trùng mã bản ghi trên Sheet",
};

export function formatConflictReason(reason: string): string {
  return CONFLICT_LABELS[reason] ?? reason;
}

export interface ConflictSummary {
  total: number;
  items: readonly { reason: string; label: string; count: number }[];
}

export function summarizeConflicts(
  conflicts: readonly SyncConflictCount[] | undefined,
): ConflictSummary {
  if (!conflicts || conflicts.length === 0) {
    return { total: 0, items: [] };
  }
  let total = 0;
  const items = conflicts
    .filter((c) => c.count > 0)
    .map((c) => {
      total += c.count;
      return {
        reason: c.reason,
        label: formatConflictReason(c.reason),
        count: c.count,
      };
    });
  return { total, items };
}

export function recentSyncLogs(
  logs: readonly SyncLogEntry[],
  limit = 5,
): readonly SyncLogEntry[] {
  return logs.slice(0, limit);
}
