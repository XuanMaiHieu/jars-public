import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useReducedMotion } from "../../use-reduced-motion";
import {
  type PageTransitionVariant,
  resolveTransitionPreset,
} from "./page-transition-logic";

export interface PageTransitionProps {
  variant?: PageTransitionVariant | undefined;
  /** Khi giá trị đổi, hiệu ứng vào chạy lại cho nội dung/panel mới. */
  transitionKey?: string | number | undefined;
  wide?: boolean | undefined;
  style?: StyleProp<ViewStyle> | undefined;
  children: ReactNode;
}

/**
 * Hiệu ứng xuất hiện nhẹ nhàng khi đổi màn, panel desktop, hoặc chuyển từ skeleton sang dữ liệu thật.
 * Tự gỡ `transform` sau khi chạy xong trên web để không làm lệch toạ độ popover/overlay đo qua `measureInWindow`.
 */
export function PageTransition({
  variant = "content",
  transitionKey,
  wide = false,
  style,
  children,
}: PageTransitionProps) {
  const reducedMotion = useReducedMotion();
  const preset = resolveTransitionPreset({
    variant,
    platform: Platform.OS,
    wide,
    reducedMotion,
  });

  const progress = useRef(new Animated.Value(preset.animate ? 0 : 1));
  const [settling, setSettling] = useState(preset.animate);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `transitionKey` chủ động kích hoạt lại hiệu ứng khi đổi nội dung.
  useEffect(() => {
    const val = progress.current;
    if (!preset.animate) {
      val.setValue(1);
      setSettling(false);
      return;
    }

    setSettling(true);
    val.setValue(0);
    const anim = Animated.timing(val, {
      toValue: 1,
      duration: preset.durationMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    anim.start(({ finished }) => {
      if (finished) setSettling(false);
    });
    return () => {
      anim.stop();
    };
  }, [
    preset.animate,
    preset.durationMs,
    preset.translateX,
    preset.translateY,
    preset.scaleFrom,
    transitionKey,
  ]);

  const anim = progress.current;
  const transforms = [];
  if (preset.translateX !== 0) {
    transforms.push({
      translateX: anim.interpolate({
        inputRange: [0, 1],
        outputRange: [preset.translateX, 0],
      }),
    });
  }
  if (preset.translateY !== 0) {
    transforms.push({
      translateY: anim.interpolate({
        inputRange: [0, 1],
        outputRange: [preset.translateY, 0],
      }),
    });
  }
  if (preset.scaleFrom !== 1) {
    transforms.push({
      scale: anim.interpolate({
        inputRange: [0, 1],
        outputRange: [preset.scaleFrom, 1],
      }),
    });
  }

  return (
    <Animated.View
      style={[
        style,
        preset.animate
          ? {
              opacity: anim,
              ...(settling && transforms.length > 0
                ? { transform: transforms }
                : {}),
            }
          : undefined,
      ]}
    >
      {children}
    </Animated.View>
  );
}
