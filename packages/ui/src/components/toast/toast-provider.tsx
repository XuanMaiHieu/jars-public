import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Animated, Easing, Platform, View } from "react-native";
import { type ResolvedTheme, radius, spacing, typeScale } from "../../tokens";
import type { FontFamilyProp } from "../shared/font-family";
import { Pressable } from "../shared/pressable";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import {
  createToastScheduler,
  DEFAULT_TOAST_BOTTOM_OFFSET,
  DEFAULT_TOAST_DURATION_MS,
  resolveToastPosition,
  type ToastItem,
  type ToastOptions,
  type ToastPlacement,
  type ToastScheduler,
  toastIconColor,
} from "./toast-controller";

export interface ToastActionsContextValue {
  showToast: (options: ToastOptions | string) => string;
  hideToast: (id?: string) => void;
}

export type ToastContextValue = ToastActionsContextValue;

const ToastActionsContext = createContext<ToastActionsContextValue | null>(
  null,
);
const ToastStateContext = createContext<ToastItem | null | undefined>(
  undefined,
);

export interface ToastProviderProps {
  children: ReactNode;
  defaultDurationMs?: number | undefined;
  /** Khoảng cách từ đáy vùng chứa tới toast (px) khi `placement` ở đáy. Mặc định 24. */
  bottomOffset?: number | undefined;
  /** Khoảng cách từ mép trên tới toast (px) khi `placement="top"`. Mặc định 12. */
  topOffset?: number | undefined;
  /** Mặc định `bottom` (tương thích cũ). App: mobile `top`, desktop `bottom-end`. */
  placement?: ToastPlacement | undefined;
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
}

const TOAST_MAX_WIDTH = 420;
const ENTER_DISTANCE = 12;
const ENTER_MS = 180;

function ToastViewport({
  bottomOffset,
  topOffset,
  placement,
  theme,
  fontFamily,
}: {
  bottomOffset: number;
  topOffset: number | undefined;
  placement: ToastPlacement;
  theme: ResolvedTheme | undefined;
  fontFamily: FontFamilyProp | undefined;
}) {
  const current = useToastState();
  const { hideToast } = useToast();
  const { palette, mode } = useJarsUi({ theme, fontFamily });
  const pos = resolveToastPosition({ placement, topOffset, bottomOffset });
  const anim = useRef(new Animated.Value(0)).current;
  const currentId = current?.id;

  useEffect(() => {
    if (currentId === undefined) return;
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: ENTER_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [currentId, anim]);

  if (!current) {
    return null;
  }

  const { top, bottom } = pos;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        alignItems: pos.alignItems,
        ...(top !== undefined ? { top } : {}),
        ...(bottom !== undefined ? { bottom } : {}),
      }}
    >
      <Animated.View
        style={{
          maxWidth: TOAST_MAX_WIDTH,
          opacity: anim,
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [pos.enterFrom * ENTER_DISTANCE, 0],
              }),
            },
          ],
        }}
      >
        <Pressable
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          accessibilityHint="Chạm để ẩn"
          onPress={() => hideToast(current.id)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing[2],
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: mode === "dark" ? palette.s3 : palette.s1,
            paddingLeft: spacing[3],
            paddingRight: current.actionLabel ? spacing[1] : spacing[4],
            minHeight: 44,
            elevation: 6,
            shadowOpacity: mode === "dark" ? 0.45 : 0.14,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 6 },
          }}
        >
          <UiIcon
            name={current.iconName}
            size={18}
            color={toastIconColor(current.tone)}
            theme={theme}
          />
          <UiText
            size={typeScale.body.size}
            lineHeight={typeScale.body.lineHeight}
            weight={600}
            color="tx"
            numberOfLines={2}
            style={{ flexShrink: 1, paddingVertical: spacing[2] }}
            theme={theme}
            fontFamily={fontFamily}
          >
            {current.message}
          </UiText>
          {current.actionLabel ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={current.actionLabel}
              onPress={() => {
                const cb = current.onAction;
                hideToast(current.id);
                cb?.();
              }}
              style={{
                justifyContent: "center",
                paddingHorizontal: spacing[3],
                minHeight: 44,
                marginLeft: spacing[1],
                borderLeftWidth: 1,
                borderLeftColor: palette.bd,
              }}
            >
              <UiText
                size={typeScale.body.size}
                lineHeight={typeScale.body.lineHeight}
                weight={700}
                color="acc"
                theme={theme}
                fontFamily={fontFamily}
              >
                {current.actionLabel}
              </UiText>
            </Pressable>
          ) : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** Provider quản lý Toast ngắn (viên gọn, vị trí theo `placement`), tách actions và state để tránh render lại caller. */
export function ToastProvider({
  children,
  defaultDurationMs = DEFAULT_TOAST_DURATION_MS,
  bottomOffset = DEFAULT_TOAST_BOTTOM_OFFSET,
  topOffset,
  placement = "bottom",
  theme,
  fontFamily,
}: ToastProviderProps) {
  const [current, setCurrent] = useState<ToastItem | null>(null);

  const schedulerRef = useRef<ToastScheduler | null>(null);
  if (schedulerRef.current === null) {
    schedulerRef.current = createToastScheduler({
      defaultDurationMs,
      onShow: setCurrent,
      onHide: () => setCurrent(null),
    });
  }

  useEffect(() => {
    const scheduler = schedulerRef.current;
    return () => {
      scheduler?.dispose();
    };
  }, []);

  const showToast = useCallback((options: ToastOptions | string) => {
    return schedulerRef.current?.show(options) ?? "";
  }, []);

  const hideToast = useCallback((id?: string) => {
    schedulerRef.current?.hide(id);
  }, []);

  const actions = useMemo<ToastActionsContextValue>(
    () => ({ showToast, hideToast }),
    [showToast, hideToast],
  );

  return (
    <ToastActionsContext.Provider value={actions}>
      <ToastStateContext.Provider value={current}>
        <View style={{ flex: 1 }}>
          {children}
          <ToastViewport
            bottomOffset={bottomOffset}
            topOffset={topOffset}
            placement={placement}
            theme={theme}
            fontFamily={fontFamily}
          />
        </View>
      </ToastStateContext.Provider>
    </ToastActionsContext.Provider>
  );
}

/** Hook ổn định để hiển thị/ẩn Toast; không re-render khi trạng thái Toast đổi. */
export function useToast(): ToastActionsContextValue {
  const ctx = useContext(ToastActionsContext);
  if (!ctx) {
    throw new Error("useToast phải nằm trong <ToastProvider>");
  }
  return ctx;
}

/** Hook đọc Toast đang hiển thị hiện tại. */
export function useToastState(): ToastItem | null {
  const ctx = useContext(ToastStateContext);
  if (ctx === undefined) {
    throw new Error("useToastState phải nằm trong <ToastProvider>");
  }
  return ctx;
}
