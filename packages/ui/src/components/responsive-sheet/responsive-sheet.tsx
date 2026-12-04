import { type ReactNode, useEffect, useId, useRef } from "react";
import {
  Modal,
  Pressable as NativePressable,
  Platform,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { type ResolvedTheme, radius, SCRIM, spacing } from "../../tokens";
import type { FontFamilyProp } from "../shared/font-family";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import {
  type ResponsiveSheetSize,
  responsiveSheetLayout,
} from "./responsive-sheet-logic";

export interface ResponsiveSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode | undefined;
  size?: ResponsiveSheetSize | undefined;
  /** Dùng khi phần thân cần bố cục riêng; khung vẫn xử lý responsive và đóng. */
  contentStyle?: StyleProp<ViewStyle> | undefined;
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
}

/** Drawer trên mobile, popup có focus trên desktop web. */
export function ResponsiveSheet({
  visible,
  onClose,
  title,
  children,
  footer,
  size = "md",
  contentStyle,
  theme,
  fontFamily,
}: ResponsiveSheetProps) {
  const { palette } = useJarsUi({ theme, fontFamily });
  const { width } = useWindowDimensions();
  const layout = responsiveSheetLayout(width, size);
  const titleId = useId();
  const focusId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!visible || !layout.desktop || Platform.OS !== "web") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    // Pha capture: TextInput của react-native-web gọi stopPropagation() cho keydown.
    document.addEventListener("keydown", onKeyDown, true);
    const focus = () => document.getElementById(focusId)?.focus();
    const timer = setTimeout(focus, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [visible, layout.desktop, focusId]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: layout.desktop ? "center" : "flex-end",
          alignItems: layout.desktop ? "center" : "stretch",
          padding: layout.desktop ? spacing[6] : 0,
        }}
      >
        <NativePressable
          accessible
          accessibilityRole="button"
          accessibilityLabel="Đóng"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
        />
        <View
          nativeID={focusId}
          accessible
          accessibilityViewIsModal
          role="dialog"
          aria-modal
          aria-labelledby={titleId}
          // react-native-web chuyển thuộc tính này thành tabindex để nhận focus.
          {...({ tabIndex: -1 } as object)}
          style={[
            {
              width: "100%",
              maxWidth: layout.maxWidth,
              maxHeight: layout.maxHeight,
              borderRadius: layout.desktop ? radius.dialog : radius["2xl"],
              borderBottomLeftRadius: layout.desktop ? radius.dialog : 0,
              borderBottomRightRadius: layout.desktop ? radius.dialog : 0,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: palette.s1,
              overflow: "hidden",
            },
            contentStyle,
          ]}
        >
          {!layout.desktop ? (
            <View style={{ alignItems: "center", paddingTop: spacing[2] }}>
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: radius.full,
                  backgroundColor: palette.s3,
                }}
              />
            </View>
          ) : null}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing[3],
              paddingHorizontal: spacing[4],
              paddingTop: spacing[3],
              paddingBottom: spacing[2],
            }}
          >
            <UiText
              nativeID={titleId}
              size={18}
              weight={700}
              accessibilityRole="header"
              style={{ flex: 1 }}
            >
              {title}
            </UiText>
            <NativePressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.button,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: palette.s2,
              }}
            >
              <UiIcon name="close" size={20} color="tx" />
            </NativePressable>
          </View>
          {children}
          {footer}
        </View>
      </View>
    </Modal>
  );
}
