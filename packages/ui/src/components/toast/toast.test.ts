import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createToastScheduler,
  DEFAULT_TOAST_BOTTOM_OFFSET,
  DEFAULT_TOAST_DURATION_MS,
  DEFAULT_TOAST_TOP_OFFSET,
  normalizeToastInput,
  resolveToastBottomOffset,
  resolveToastPosition,
  type ToastItem,
  toastIconColor,
} from "./toast-controller";

describe("resolveToastPosition", () => {
  it("top: giữa mép trên, trượt từ trên xuống, offset mặc định 12", () => {
    expect(resolveToastPosition({ placement: "top" })).toEqual({
      top: DEFAULT_TOAST_TOP_OFFSET,
      alignItems: "center",
      enterFrom: -1,
    });
    expect(resolveToastPosition({ placement: "top", topOffset: 59 }).top).toBe(
      59,
    );
    expect(resolveToastPosition({ placement: "top", topOffset: -5 }).top).toBe(
      0,
    );
    expect(
      resolveToastPosition({ placement: "top", topOffset: Number.NaN }).top,
    ).toBe(DEFAULT_TOAST_TOP_OFFSET);
  });

  it("bottom-end: góc dưới phải; bottom (mặc định): giữa đáy", () => {
    expect(
      resolveToastPosition({ placement: "bottom-end", bottomOffset: 24 }),
    ).toEqual({ bottom: 24, alignItems: "flex-end", enterFrom: 1 });
    expect(resolveToastPosition({})).toEqual({
      bottom: DEFAULT_TOAST_BOTTOM_OFFSET,
      alignItems: "center",
      enterFrom: 1,
    });
  });
});

describe("toastIconColor", () => {
  it("map tone → token màu", () => {
    expect(toastIconColor("success")).toBe("ok");
    expect(toastIconColor("error")).toBe("err");
    expect(toastIconColor("default")).toBe("acc");
  });
});

describe("toast-controller", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("normalizes string and object toast inputs", () => {
    expect(normalizeToastInput("Đã lưu · chờ đồng bộ", "t-1")).toEqual({
      id: "t-1",
      message: "Đã lưu · chờ đồng bộ",
      actionLabel: undefined,
      onAction: undefined,
      durationMs: DEFAULT_TOAST_DURATION_MS,
      tone: "default",
      iconName: "check_circle",
    });

    expect(
      normalizeToastInput(
        {
          message: "Không thể đồng bộ",
          tone: "error",
          actionLabel: "Thử lại",
          durationMs: 6000,
        },
        "t-2",
      ),
    ).toMatchObject({
      id: "t-2",
      tone: "error",
      iconName: "error",
      actionLabel: "Thử lại",
      durationMs: 6000,
    });
  });

  it("auto-hides after configured duration", () => {
    let active: ToastItem | null = null;
    const scheduler = createToastScheduler({
      defaultDurationMs: 3000,
      onShow: (item) => {
        active = item;
      },
      onHide: () => {
        active = null;
      },
    });

    scheduler.show("Đã xoá giao dịch");
    expect(active).not.toBeNull();

    vi.advanceTimersByTime(2999);
    expect(active).not.toBeNull();

    vi.advanceTimersByTime(1);
    expect(active).toBeNull();
  });

  it("resets timer when replaced by a newer toast", () => {
    const state: { active: ToastItem | null } = { active: null };
    const onHide = vi.fn(() => {
      state.active = null;
    });
    const scheduler = createToastScheduler({
      defaultDurationMs: 2000,
      onShow: (item) => {
        state.active = item;
      },
      onHide,
    });

    const firstId = scheduler.show("Thông báo 1");
    vi.advanceTimersByTime(1500);
    scheduler.show("Thông báo 2");

    // 500ms sau (mốc 2000ms của thông báo 1) không được ẩn nhầm thông báo 2
    vi.advanceTimersByTime(500);
    expect(state.active?.message).toBe("Thông báo 2");
    expect(onHide).not.toHaveBeenCalled();

    // Calling hide with old id must be ignored
    scheduler.hide(firstId);
    expect(state.active?.message).toBe("Thông báo 2");

    vi.advanceTimersByTime(1500);
    expect(state.active).toBeNull();
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it("keeps toast open when durationMs is 0 until hidden manually", () => {
    const state: { active: ToastItem | null } = { active: null };
    const scheduler = createToastScheduler({
      onShow: (item) => {
        state.active = item;
      },
      onHide: () => {
        state.active = null;
      },
    });

    scheduler.show({ message: "Đang xử lý", durationMs: 0 });
    vi.advanceTimersByTime(60_000);
    expect(state.active?.message).toBe("Đang xử lý");

    scheduler.hide();
    expect(state.active).toBeNull();
  });

  it("cancels pending timer on dispose (unmount) without triggering onHide", () => {
    const onHide = vi.fn();
    const scheduler = createToastScheduler({
      defaultDurationMs: 3000,
      onShow: () => {},
      onHide,
    });

    scheduler.show("Đã lưu");
    expect(vi.getTimerCount()).toBe(1);

    scheduler.dispose();
    expect(vi.getTimerCount()).toBe(0);

    vi.advanceTimersByTime(10_000);
    expect(onHide).not.toHaveBeenCalled();
  });

  it("replaces previous toast and cancels its timer when two toasts are shown consecutively", () => {
    const state: { active: ToastItem | null } = { active: null };
    const onHide = vi.fn(() => {
      state.active = null;
    });
    const scheduler = createToastScheduler({
      onShow: (item) => {
        state.active = item;
      },
      onHide,
    });

    scheduler.show({ message: "Toast 1", durationMs: 1000 });
    expect(vi.getTimerCount()).toBe(1);
    expect(state.active?.message).toBe("Toast 1");

    scheduler.show({ message: "Toast 2", durationMs: 5000 });
    expect(vi.getTimerCount()).toBe(1);
    expect(state.active?.message).toBe("Toast 2");

    vi.advanceTimersByTime(1000);
    expect(state.active?.message).toBe("Toast 2");
    expect(onHide).not.toHaveBeenCalled();

    vi.advanceTimersByTime(4000);
    expect(state.active).toBeNull();
    expect(onHide).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resolves toast bottom offset with safe defaults", () => {
    expect(resolveToastBottomOffset()).toBe(DEFAULT_TOAST_BOTTOM_OFFSET);
    expect(resolveToastBottomOffset(92)).toBe(92);
    expect(resolveToastBottomOffset(0)).toBe(0);
    expect(resolveToastBottomOffset(-12)).toBe(0);
    expect(resolveToastBottomOffset(Number.NaN)).toBe(
      DEFAULT_TOAST_BOTTOM_OFFSET,
    );
    expect(resolveToastBottomOffset(Number.POSITIVE_INFINITY)).toBe(
      DEFAULT_TOAST_BOTTOM_OFFSET,
    );
  });
});
