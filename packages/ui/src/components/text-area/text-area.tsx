import { useState } from "react";
import {
  type StyleProp,
  TextInput,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { type ResolvedTheme, spacing, typeScale } from "../../tokens";
import { getFieldStyles } from "../input/field-styles";
import { FieldWrapper } from "../input/field-wrapper";
import type { FontFamilyProp } from "../shared/font-family";
import { useJarsUi } from "../shared/ui-context";

export interface TextAreaProps
  extends Omit<TextInputProps, "editable" | "style" | "multiline"> {
  label?: string | undefined;
  error?: string | undefined;
  helperText?: string | undefined;
  disabled?: boolean | undefined;
  rows?: number | undefined;
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
  /** Style của khung ngoài (nhãn + ô nhập + dòng lỗi); thay cho `containerClassName` cũ. */
  containerStyle?: StyleProp<ViewStyle> | undefined;
}

/** Ô nhập nhiều dòng (ghi chú dài), dùng chung trạng thái nhãn/lỗi với Input. */
export function TextArea({
  label,
  error,
  helperText,
  disabled = false,
  rows = 4,
  theme,
  fontFamily,
  containerStyle,
  onFocus,
  onBlur,
  accessibilityLabel,
  placeholder,
  ...rest
}: TextAreaProps) {
  const [focused, setFocused] = useState(false);
  const { palette, familyFor } = useJarsUi({ theme, fontFamily });
  const hasError = Boolean(error && error.trim().length > 0);
  const { control } = getFieldStyles({ hasError, focused, disabled }, palette);
  const minHeight = Math.max(96, rows * 24 + 24);
  const family = familyFor(400);

  return (
    <FieldWrapper
      label={label}
      error={error}
      helperText={helperText}
      disabled={disabled}
      theme={theme}
      fontFamily={fontFamily}
      style={containerStyle}
    >
      <TextInput
        multiline
        numberOfLines={rows}
        textAlignVertical="top"
        editable={!disabled}
        placeholder={placeholder}
        placeholderTextColor={palette.tx3}
        accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
        accessibilityState={{ disabled }}
        accessibilityHint={error ?? helperText}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          control,
          {
            minHeight,
            paddingVertical: spacing[3],
            fontSize: typeScale.bodyLg.size,
            lineHeight: typeScale.bodyLg.lineHeight,
            ...(family ? { fontFamily: family } : null),
          },
        ]}
      />
    </FieldWrapper>
  );
}
