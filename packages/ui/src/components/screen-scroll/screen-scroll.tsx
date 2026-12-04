import type { ReactNode } from "react";
import {
  Platform,
  ScrollView,
  type ScrollViewProps,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from "react-native";
import { useJarsUi } from "../shared/ui-context";
import {
  detectOverlayScrollbar,
  resolveWebScrollRightPadding,
  type ScrollEndInput,
  scrollEndPadding,
  WEB_SCROLLBAR_GUTTER,
  webScrollCss,
} from "./screen-scroll-logic";

const IS_WEB = Platform.OS === "web";

/**
 * Style chung cho mọi vùng cuộn dọc trên web (thanh cuộn mảnh màu `bd`, overscroll contain).
 * Native: `undefined` (ScrollView tự xử lý). Dùng cho `FlatList` không bọc được bằng `ScrollColumn`.
 */
export function useScrollColumnStyle(): StyleProp<ViewStyle> {
  const { palette } = useJarsUi();
  return IS_WEB ? (webScrollCss(palette) as unknown as ViewStyle) : undefined;
}

/** Đệm phải cần thêm khi trình duyệt web dùng overlay scrollbar (macOS); classic/native trả 0. */
export function useWebScrollGutter(): number {
  return IS_WEB && detectOverlayScrollbar() ? WEB_SCROLLBAR_GUTTER : 0;
}

export interface ScrollColumnProps
  extends Omit<ScrollViewProps, "showsVerticalScrollIndicator" | "horizontal"> {
  /** Những gì đè lên đáy vùng cuộn; quyết định đệm đáy của nội dung (`scrollEndPadding`). */
  bottom?: ScrollEndInput | undefined;
  children?: ReactNode;
}

/**
 * Vùng cuộn dọc dùng chung cho mọi màn (W-02): header của màn đặt NGOÀI component này
 * để đứng yên; mỗi cột desktop là một `ScrollColumn` riêng. Thanh cuộn luôn hiện (mảnh, màu `bd`).
 * Co giãn như ScrollView gốc (flexGrow/flexShrink 1) + `minHeight: 0` để co được trong cột;
 * truyền `style` để đổi (vd `flexGrow: 0` cho panel co theo nội dung).
 */
export function ScrollColumn({
  style,
  contentContainerStyle,
  bottom,
  children,
  ...rest
}: ScrollColumnProps) {
  const scrollStyle = useScrollColumnStyle();
  const webGutter = useWebScrollGutter();
  const webPaddingRight = resolveWebScrollRightPadding(
    StyleSheet.flatten(contentContainerStyle),
    webGutter > 0,
  );
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      {...rest}
      showsVerticalScrollIndicator
      style={[{ minHeight: 0 }, scrollStyle, style]}
      contentContainerStyle={[
        contentContainerStyle,
        {
          paddingBottom: scrollEndPadding(bottom),
          ...(webPaddingRight !== undefined
            ? { paddingRight: webPaddingRight }
            : null),
        },
      ]}
    >
      {children}
    </ScrollView>
  );
}
