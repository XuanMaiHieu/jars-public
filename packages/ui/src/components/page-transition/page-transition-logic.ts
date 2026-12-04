export type PageTransitionVariant =
  | "route-push"
  | "route-modal"
  | "panel"
  | "content";

export interface TransitionPresetInput {
  variant: PageTransitionVariant;
  platform: string;
  wide?: boolean | undefined;
  reducedMotion?: boolean | undefined;
}

export interface TransitionPreset {
  animate: boolean;
  durationMs: number;
  translateX: number;
  translateY: number;
  scaleFrom: number;
}

const NO_TRANSITION: TransitionPreset = {
  animate: false,
  durationMs: 0,
  translateX: 0,
  translateY: 0,
  scaleFrom: 1,
};

/**
 * Chọn thông số chuyển tiếp theo loại màn, nền tảng và chế độ giảm chuyển động.
 * - `route-push` / `route-modal` trên native do Stack tự tạo hiệu ứng, nên không lặp lại ở nội dung.
 * - `panel` / `content` chạy trên cả web lẫn native để chuyển đổi khung mượt mà.
 */
export function resolveTransitionPreset({
  variant,
  platform,
  wide = false,
  reducedMotion = false,
}: TransitionPresetInput): TransitionPreset {
  if (reducedMotion) return NO_TRANSITION;

  if (variant === "route-push") {
    if (platform !== "web") return NO_TRANSITION;
    return wide
      ? {
          animate: true,
          durationMs: 170,
          translateX: 0,
          translateY: 8,
          scaleFrom: 1,
        }
      : {
          animate: true,
          durationMs: 190,
          translateX: 18,
          translateY: 0,
          scaleFrom: 1,
        };
  }

  if (variant === "route-modal") {
    if (platform !== "web") return NO_TRANSITION;
    return wide
      ? {
          animate: true,
          durationMs: 180,
          translateX: 0,
          translateY: 12,
          scaleFrom: 0.985,
        }
      : {
          animate: true,
          durationMs: 210,
          translateX: 0,
          translateY: 24,
          scaleFrom: 1,
        };
  }

  if (variant === "panel") {
    return {
      animate: true,
      durationMs: 150,
      translateX: 0,
      translateY: 6,
      scaleFrom: 1,
    };
  }

  return {
    animate: true,
    durationMs: 160,
    translateX: 0,
    translateY: 4,
    scaleFrom: 1,
  };
}
