import { type ReactNode, useId } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import {
  type ResolvedTheme,
  radius,
  SCRIM,
  spacing,
  typeScale,
} from "../../tokens";
import { Button } from "../button/button";
import type { FontFamilyProp } from "../shared/font-family";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import { type DialogVariant, resolveDialogConfig } from "./dialog-styles";

export interface DialogProps {
  visible: boolean;
  title: string;
  description?: string | undefined;
  children?: ReactNode | undefined;
  variant?: DialogVariant | undefined;
  /** Tên Material Symbols snake_case (mặc định `"delete"` khi `variant="danger"`). */
  icon?: string | undefined;
  cancelLabel?: string | undefined;
  confirmLabel?: string | undefined;
  onCancel: () => void;
  onConfirm: () => void;
  loading?: boolean | undefined;
  dismissOnBackdrop?: boolean | undefined;
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
}

/**
 * Hộp thoại xác nhận 2 nút (Huỷ / hành động), hỗ trợ biến thể nguy hiểm khi xoá.
 *
 * Màu lấy từ `JarsUiProvider` qua React context; context đi xuyên qua `Modal`
 * (native: con của RCTModalHostView; web: portal) nên không cần đặt lại gì bên trong.
 */
export function Dialog({
  visible,
  title,
  description,
  children,
  variant = "default",
  icon,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  loading = false,
  dismissOnBackdrop = true,
  theme,
  fontFamily,
}: DialogProps) {
  const { palette } = useJarsUi({ theme, fontFamily });
  const titleId = useId();
  const canDismissOnBackdrop = dismissOnBackdrop && !loading;
  const cfg = resolveDialogConfig({
    variant,
    icon,
    cancelLabel,
    confirmLabel,
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!loading) onCancel();
      }}
    >
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: spacing[6],
        }}
      >
        <Pressable
          accessible={canDismissOnBackdrop}
          importantForAccessibility={canDismissOnBackdrop ? "auto" : "no"}
          accessibilityRole={canDismissOnBackdrop ? "button" : undefined}
          accessibilityLabel={
            canDismissOnBackdrop ? "Đóng hộp thoại" : undefined
          }
          disabled={!canDismissOnBackdrop}
          onPress={canDismissOnBackdrop ? onCancel : undefined}
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
        />

        <View
          accessibilityViewIsModal
          role="dialog"
          aria-modal
          aria-labelledby={titleId}
          style={{
            width: "100%",
            maxWidth: 400,
            borderRadius: radius.dialog,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: palette.s1,
            padding: spacing[6],
            gap: spacing[4],
          }}
        >
          {cfg.iconName ? (
            <View
              style={{
                width: 48,
                height: 48,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: radius.lg,
                backgroundColor: palette.s2,
              }}
            >
              <UiIcon
                name={cfg.iconName}
                size={24}
                color={variant === "danger" ? "err" : "acc"}
                theme={theme}
              />
            </View>
          ) : null}

          <UiText
            nativeID={titleId}
            accessibilityRole="header"
            size={typeScale.headline.size}
            lineHeight={typeScale.headline.lineHeight}
            weight={700}
            theme={theme}
            fontFamily={fontFamily}
          >
            {title}
          </UiText>

          {description ? (
            <UiText
              size={typeScale.body.size}
              lineHeight={typeScale.body.lineHeight}
              color="tx2"
              theme={theme}
              fontFamily={fontFamily}
            >
              {description}
            </UiText>
          ) : null}

          {children}

          <View
            style={{
              marginTop: spacing[1],
              flexDirection: "row",
              gap: spacing[2],
            }}
          >
            <View style={{ flex: 1 }}>
              <Button
                label={cfg.cancelLabel}
                variant="secondary"
                disabled={loading}
                onPress={onCancel}
                theme={theme}
                fontFamily={fontFamily}
                fullWidth
              />
            </View>

            <View style={{ flex: 1 }}>
              <Button
                label={cfg.confirmLabel}
                variant={variant === "danger" ? "danger-solid" : "primary"}
                loading={loading}
                onPress={onConfirm}
                theme={theme}
                fontFamily={fontFamily}
                fullWidth
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
