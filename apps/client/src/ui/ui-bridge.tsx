import { breakpoints } from "@jars/ui";
import {
  JarsUiProvider,
  SkeletonPulseProvider,
  ToastProvider,
  tabBarHeight,
} from "@jars/ui/components";
import { usePathname, useSegments } from "expo-router";
import type { ReactNode } from "react";
import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFont } from "../fonts/font-provider";
import { useTheme } from "../theme/theme-provider";
import {
  computeToastBottomOffset,
  isTabBarRoute,
  TOAST_TOP_GAP,
} from "./toast-offset";

/**
 * Cầu nối app → component của @jars/ui: truyền theme đang áp dụng và font người dùng chọn
 * (packages/ui không import apps/*, nên app chủ động cấp qua context).
 */
export function UiBridge({ children }: { children: ReactNode }) {
  const { resolved } = useTheme();
  const font = useFont();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const segments = useSegments();

  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const hasTabBar = !wide && isTabBarRoute(pathname, segments[0]);
  const bottomOffset = computeToastBottomOffset({
    wide,
    hasTabBar,
    tabBarHeight: tabBarHeight(insets.bottom),
    bottomInset: insets.bottom,
  });

  // Mobile: viên gọn ở mép trên (không đè tab bar / nút + / thanh Lưu).
  // Desktop: góc dưới phải, không che cột nội dung chính.
  return (
    <JarsUiProvider mode={resolved} familyFor={font.familyFor}>
      <SkeletonPulseProvider>
        <ToastProvider
          placement={wide ? "bottom-end" : "top"}
          topOffset={insets.top + TOAST_TOP_GAP}
          bottomOffset={bottomOffset}
        >
          {children}
        </ToastProvider>
      </SkeletonPulseProvider>
    </JarsUiProvider>
  );
}
