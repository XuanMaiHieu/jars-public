import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from "react";
import {
  Animated,
  type DimensionValue,
  Easing,
  Platform,
  type StyleProp,
  View,
  type ViewStyle,
} from "react-native";
import { useReducedMotion } from "../../use-reduced-motion";
import { useJarsUi } from "../shared/ui-context";
import {
  resolveSkeletonColor,
  SKELETON_CYCLE_MS,
  SKELETON_MAX_OPACITY,
  SKELETON_MIN_OPACITY,
  SKELETON_REDUCED_MOTION_OPACITY,
  type SkeletonTone,
} from "./skeleton-logic";

const SkeletonPulseContext = createContext<Animated.Value | null>(null);

function useLoopPulse(active: boolean): Animated.Value {
  const reduced = useReducedMotion();
  const valueRef = useRef(new Animated.Value(SKELETON_MAX_OPACITY));

  useEffect(() => {
    const val = valueRef.current;
    if (!active) return;
    if (reduced) {
      val.setValue(SKELETON_REDUCED_MOTION_OPACITY);
      return;
    }

    val.setValue(SKELETON_MIN_OPACITY);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(val, {
          toValue: SKELETON_MAX_OPACITY,
          duration: SKELETON_CYCLE_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(val, {
          toValue: SKELETON_MIN_OPACITY,
          duration: SKELETON_CYCLE_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [active, reduced]);

  return valueRef.current;
}

/** Đồng bộ nhịp nhấp nháy của mọi `SkeletonBox` trên cùng màn hình. */
export function SkeletonPulseProvider({ children }: { children: ReactNode }) {
  const pulse = useLoopPulse(true);
  return (
    <SkeletonPulseContext.Provider value={pulse}>
      {children}
    </SkeletonPulseContext.Provider>
  );
}

/** Lấy `Animated.Value` nhịp nhấp nháy dùng chung (tự tạo nhịp riêng nếu nằm ngoài provider). */
export function useSkeletonPulse(): Animated.Value {
  const shared = useContext(SkeletonPulseContext);
  const local = useLoopPulse(shared === null);
  return shared ?? local;
}

export interface SkeletonBoxProps {
  width?: DimensionValue | undefined;
  height?: DimensionValue | undefined;
  borderRadius?: number | undefined;
  tone?: SkeletonTone | undefined;
  bordered?: boolean | undefined;
  style?: StyleProp<ViewStyle> | undefined;
  children?: ReactNode | undefined;
}

/**
 * Khối khung xương theo token của `@jars/ui`.
 * - Khi không có `children`: tự nhấp nháy đồng bộ qua `useSkeletonPulse()`.
 * - Khi có `children`: đóng vai trò vỏ thẻ tĩnh để các `SkeletonBox` con bên trong tự nhấp nháy, tránh cộng dồn opacity.
 */
export function SkeletonBox({
  width,
  height,
  borderRadius = 8,
  tone = "s3",
  bordered = false,
  style,
  children,
}: SkeletonBoxProps) {
  const { palette } = useJarsUi();
  const pulse = useSkeletonPulse();
  const baseStyle: ViewStyle = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    borderRadius,
    backgroundColor: resolveSkeletonColor(palette, tone),
    ...(bordered ? { borderWidth: 1, borderColor: palette.bd } : {}),
  };

  if (children !== undefined) {
    return <View style={[baseStyle, style]}>{children}</View>;
  }

  return <Animated.View style={[baseStyle, { opacity: pulse }, style]} />;
}
