import type { ReactNode } from "react";
import {
  ActivityIndicator,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { type ResolvedTheme, typeScale } from "../../tokens";
import type { FontFamilyProp } from "../shared/font-family";
import { Pressable } from "../shared/pressable";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import { type ButtonVariant, getButtonStyles } from "./button-styles";

export interface ButtonProps
  extends Omit<PressableProps, "children" | "style" | "disabled"> {
  label: string;
  variant?: ButtonVariant | undefined;
  disabled?: boolean | undefined;
  loading?: boolean | undefined;
  /** Icon tuỳ biến đặt bên trái nhãn. */
  icon?: ReactNode | undefined;
  /** Tên Material Symbols snake_case (vd `add`, `delete`) đặt bên trái nhãn. */
  iconName?: string | undefined;
  fullWidth?: boolean | undefined;
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
  /** Style bổ sung cho vùng nút (thay cho `className` cũ). */
  style?: StyleProp<ViewStyle> | undefined;
}

/** Nút hành động chuẩn (chiều cao tối thiểu 48px, hỗ trợ 5 biến thể theo design). */
export function Button({
  label,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  iconName,
  fullWidth = false,
  theme,
  fontFamily,
  style,
  accessibilityLabel,
  ...rest
}: ButtonProps) {
  const { palette } = useJarsUi({ theme, fontFamily });
  const isDisabled = disabled || loading;
  const { container, textColor } = getButtonStyles({
    variant,
    disabled: isDisabled,
    palette,
  });
  const t = typeScale.bodyLg;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      {...rest}
      style={({ pressed }) => [
        container,
        { minHeight: 48 },
        fullWidth ? { width: "100%" } : null,
        !isDisabled && pressed ? { opacity: 0.8 } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : icon ? (
        icon
      ) : iconName ? (
        <UiIcon name={iconName} size={20} color={textColor} theme={theme} />
      ) : null}
      <UiText
        numberOfLines={1}
        size={t.size}
        lineHeight={t.lineHeight}
        weight={700}
        color={textColor}
        theme={theme}
        fontFamily={fontFamily}
      >
        {label}
      </UiText>
    </Pressable>
  );
}
