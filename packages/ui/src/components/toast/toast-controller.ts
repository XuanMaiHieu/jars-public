export type ToastTone = "default" | "success" | "error";

export const DEFAULT_TOAST_DURATION_MS = 4000;
export const DEFAULT_TOAST_BOTTOM_OFFSET = 24;

export function resolveToastBottomOffset(bottomOffset?: number): number {
  if (bottomOffset === undefined || !Number.isFinite(bottomOffset)) {
    return DEFAULT_TOAST_BOTTOM_OFFSET;
  }
  return Math.max(0, bottomOffset);
}

/**
 * Vị trí toast:
 * - `top`: viên gọn giữa mép trên (mobile, tránh tab bar / nút + / thanh Lưu).
 * - `bottom-end`: góc dưới phải (desktop, không che nội dung chính).
 * - `bottom`: giữa đáy (cũ, giữ tương thích).
 */
export type ToastPlacement = "top" | "bottom" | "bottom-end";

export interface ToastPosition {
  top?: number;
  bottom?: number;
  alignItems: "center" | "flex-end";
  /** Hướng trượt vào: -1 từ trên xuống, 1 từ dưới lên. */
  enterFrom: -1 | 1;
}

const finiteOr = (v: number | undefined, fallback: number): number =>
  v === undefined || !Number.isFinite(v) ? fallback : Math.max(0, v);

export const DEFAULT_TOAST_TOP_OFFSET = 12;

/** Toạ độ khung chứa toast theo `placement` (thuần, có test). */
export function resolveToastPosition({
  placement = "bottom",
  topOffset,
  bottomOffset,
}: {
  placement?: ToastPlacement | undefined;
  topOffset?: number | undefined;
  bottomOffset?: number | undefined;
}): ToastPosition {
  if (placement === "top") {
    return {
      top: finiteOr(topOffset, DEFAULT_TOAST_TOP_OFFSET),
      alignItems: "center",
      enterFrom: -1,
    };
  }
  return {
    bottom: resolveToastBottomOffset(bottomOffset),
    alignItems: placement === "bottom-end" ? "flex-end" : "center",
    enterFrom: 1,
  };
}

/** Màu icon theo tone: thành công = ok, lỗi = err, còn lại = acc. */
export function toastIconColor(tone: ToastTone): "ok" | "err" | "acc" {
  if (tone === "success") return "ok";
  if (tone === "error") return "err";
  return "acc";
}

export interface ToastOptions {
  message: string;
  actionLabel?: string | undefined;
  onAction?: (() => void) | undefined;
  /** Thời gian tự ẩn (ms). Truyền `0` hoặc `Infinity` để giữ cho tới khi tự đóng. */
  durationMs?: number | undefined;
  tone?: ToastTone | undefined;
  /** Tên Material Symbols snake_case. */
  icon?: string | undefined;
}

export interface ToastItem {
  id: string;
  message: string;
  actionLabel?: string | undefined;
  onAction?: (() => void) | undefined;
  durationMs: number;
  tone: ToastTone;
  iconName: string;
}

export function resolveToastIcon(tone: ToastTone, icon?: string): string {
  const trimmed = icon?.trim();
  if (trimmed && trimmed.length > 0) return trimmed;
  return tone === "error" ? "error" : "check_circle";
}

export function normalizeToastInput(
  input: ToastOptions | string,
  id: string,
  defaultDurationMs = DEFAULT_TOAST_DURATION_MS,
): ToastItem {
  const opts: ToastOptions =
    typeof input === "string" ? { message: input } : input;
  const tone = opts.tone ?? "default";
  const durationMs = opts.durationMs ?? defaultDurationMs;

  return {
    id,
    message: opts.message,
    actionLabel: opts.actionLabel,
    onAction: opts.onAction,
    durationMs,
    tone,
    iconName: resolveToastIcon(tone, opts.icon),
  };
}

export interface ToastScheduler {
  show: (input: ToastOptions | string) => string;
  hide: (id?: string) => void;
  dispose: () => void;
}

/** Bộ điều phối timer tự ẩn Toast thuần JS (dùng lại được cả trong test fake timers). */
export function createToastScheduler({
  onShow,
  onHide,
  defaultDurationMs = DEFAULT_TOAST_DURATION_MS,
}: {
  onShow: (item: ToastItem) => void;
  onHide: () => void;
  defaultDurationMs?: number | undefined;
}): ToastScheduler {
  let seq = 0;
  let activeId: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const hide = (id?: string) => {
    if (id !== undefined && id !== activeId) return;
    if (activeId === null) return;
    clearTimer();
    activeId = null;
    onHide();
  };

  const show = (input: ToastOptions | string): string => {
    clearTimer();
    seq += 1;
    const id = `toast-${seq}`;
    const item = normalizeToastInput(input, id, defaultDurationMs);
    activeId = id;
    onShow(item);

    if (item.durationMs > 0 && Number.isFinite(item.durationMs)) {
      timer = setTimeout(() => {
        hide(id);
      }, item.durationMs);
    }
    return id;
  };

  const dispose = () => {
    clearTimer();
    activeId = null;
  };

  return { show, hide, dispose };
}
