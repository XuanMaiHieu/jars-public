import { useEffect, useState } from "react";

export interface ReduceMotionSource {
  isReduceMotionEnabled(): Promise<boolean>;
  addEventListener(
    eventName: "reduceMotionChanged",
    handler: (enabled: boolean) => void,
  ): { remove(): void };
}

/**
 * Đăng ký lắng nghe trạng thái giảm chuyển động của hệ thống.
 * Tách thành hàm thuần để unit test được mà không cần kéo runtime `react-native`.
 */
export function subscribeReducedMotion(
  source: ReduceMotionSource,
  onChange: (enabled: boolean) => void,
): () => void {
  let active = true;

  source
    .isReduceMotionEnabled()
    .then((enabled) => {
      if (active) onChange(enabled);
    })
    .catch(() => undefined);

  const sub = source.addEventListener("reduceMotionChanged", (enabled) => {
    if (active) onChange(enabled);
  });

  return () => {
    active = false;
    sub.remove();
  };
}

/** Hook dùng chung đọc `AccessibilityInfo.isReduceMotionEnabled` (ADR 16: không import `react-native` ở top-level). */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void import("react-native")
      .then(({ AccessibilityInfo }) => {
        if (cancelled) return;
        unsubscribe = subscribeReducedMotion(AccessibilityInfo, setReduced);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  return reduced;
}
