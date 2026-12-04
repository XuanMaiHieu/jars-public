import type { ColorToken } from "../../tokens";

/**
 * Phần trăm thu nhập đã chi, làm tròn và kẹp trong 0–100.
 * - `expense` lấy độ lớn (chấp nhận số âm).
 * - Không có thu nhập: có chi → 100 (đã chi hết), không chi → 0.
 * - Giá trị không hữu hạn → 0.
 */
export function spentPercent(income: number, expense: number): number {
  if (!Number.isFinite(income) || !Number.isFinite(expense)) return 0;
  const spent = Math.abs(expense);
  if (spent === 0) return 0;
  if (income <= 0) return 100;
  return clampPercent(Math.round((spent / income) * 100));
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function spentCaption(percent: number): string {
  return `Đã chi ${clampPercent(percent)}% thu nhập của tháng`;
}

export type SyncStatus = "synced" | "syncing" | "error" | "offline";

export interface SyncStatusMeta {
  label: string;
  /** Token màu của chấm trạng thái (canvas Main: ok / acc / err / tx3). */
  dot: ColorToken;
}

const SYNC_META: Record<SyncStatus, SyncStatusMeta> = {
  synced: { label: "Đã đồng bộ", dot: "ok" },
  syncing: { label: "Đang đồng bộ…", dot: "acc" },
  error: { label: "Lỗi đồng bộ", dot: "err" },
  offline: { label: "Offline", dot: "tx3" },
};

export function syncStatusMeta(status: SyncStatus): SyncStatusMeta {
  return SYNC_META[status];
}

/** Màu số dư: âm → "err", còn lại "tx". */
export function balanceToneOf(value: number): "tx" | "err" {
  return value < 0 ? "err" : "tx";
}
