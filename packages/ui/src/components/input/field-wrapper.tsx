import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { type ResolvedTheme, spacing, typeScale } from "../../tokens";
import type { FontFamilyProp } from "../shared/font-family";
import { useJarsUi } from "../shared/ui-context";
import { UiText } from "../shared/ui-text";
import { getFieldStyles } from "./field-styles";

export interface FieldWrapperProps {
  label?: string | undefined;
  error?: string | undefined;
  helperText?: string | undefined;
  disabled?: boolean | undefined;
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
  style?: StyleProp<ViewStyle> | undefined;
  children: ReactNode;
}

/** Khung nhãn + ô nhập + dòng lỗi/gợi ý dùng chung cho Input và TextArea. */
export function FieldWrapper({
  label,
  error,
  helperText,
  disabled = false,
  theme,
  fontFamily,
  style,
  children,
}: FieldWrapperProps) {
  const { palette } = useJarsUi({ theme, fontFamily });
  const hasError = Boolean(error && error.trim().length > 0);
  const { labelColor } = getFieldStyles(
    { hasError, focused: false, disabled },
    palette,
  );

  return (
    <View style={[{ gap: spacing[2] }, style]}>
      {label ? (
        <UiText
          size={typeScale.label.size}
          lineHeight={typeScale.label.lineHeight}
          weight={600}
          color={labelColor}
          theme={theme}
          fontFamily={fontFamily}
        >
          {label}
        </UiText>
      ) : null}
      {children}
      {hasError ? (
        <UiText
          accessibilityLiveRegion="polite"
          size={typeScale.label.size}
          lineHeight={typeScale.label.lineHeight}
          weight={600}
          color="err"
          theme={theme}
          fontFamily={fontFamily}
        >
          {error}
        </UiText>
      ) : helperText ? (
        <UiText
          size={typeScale.small.size}
          lineHeight={typeScale.small.lineHeight}
          weight={400}
          color="tx3"
          theme={theme}
          fontFamily={fontFamily}
        >
          {helperText}
        </UiText>
      ) : null}
    </View>
  );
}
