import { useState } from "react";
import {
  type StyleProp,
  TextInput,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { type ResolvedTheme, typeScale } from "../../tokens";
import type { FontFamilyProp } from "../shared/font-family";
import { useJarsUi } from "../shared/ui-context";
import { getFieldStyles } from "./field-styles";
import { FieldWrapper } from "./field-wrapper";

export interface InputProps
  extends Omit<TextInputProps, "editable" | "style" | "multiline"> {
  label?: string | undefined;
  error?: string | undefined;
  helperText?: string | undefined;
  disabled?: boolean | undefined;
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
  /** Style của khung ngoài (nhãn + ô nhập + dòng lỗi); thay cho `containerClassName` cũ. */
  containerStyle?: StyleProp<ViewStyle> | undefined;
}

/** Ô nhập một dòng chuẩn theo design (cao tối thiểu 48px, bo góc 12px). */
export function Input({
  label,
  error,
  helperText,
  disabled = false,
  theme,
  fontFamily,
  containerStyle,
  onFocus,
  onBlur,
  accessibilityLabel,
  placeholder,
  textAlign,
  ...rest
}: InputProps) {
  const [focused, setFocused] = useState(false);
  const { palette, familyFor } = useJarsUi({ theme, fontFamily });
  const hasError = Boolean(error && error.trim().length > 0);
  const { control } = getFieldStyles(
    { hasError, focused, disabled, textAlign },
    palette,
  );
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
        editable={!disabled}
        placeholder={placeholder}
        placeholderTextColor={palette.tx3}
        accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
        accessibilityState={{ disabled }}
        accessibilityHint={error ?? helperText}
        textAlign={textAlign}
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
            minHeight: 48,
            fontSize: typeScale.bodyLg.size,
            ...(family ? { fontFamily: family } : null),
          },
        ]}
      />
    </FieldWrapper>
  );
}
