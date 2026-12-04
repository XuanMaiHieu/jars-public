import type { TextInputProps, TextStyle } from "react-native";
import { type ColorPalette, radius, spacing } from "../../tokens";

export interface FieldStyleState {
  hasError: boolean;
  focused: boolean;
  disabled: boolean;
  textAlign?: TextInputProps["textAlign"] | undefined;
}

export interface FieldStyles {
  /** Màu chữ của nhãn. */
  labelColor: string;
  /** Style của ô nhập (viền, nền, màu chữ, bo góc). */
  control: TextStyle;
  borderWidth: number;
}

/** Style cho nhãn, ô nhập và trạng thái lỗi/focus/disabled (màu từ palette của context). */
export function getFieldStyles(
  { hasError, focused, disabled, textAlign }: FieldStyleState,
  palette: ColorPalette,
): FieldStyles {
  const labelColor = hasError
    ? palette.err
    : disabled
      ? palette.tx3
      : palette.tx2;
  const borderColor = hasError
    ? palette.err
    : focused && !disabled
      ? palette.acc
      : palette.bd;
  const borderWidth = hasError ? 1.5 : 1;

  const resolvedAlign: TextStyle["textAlign"] | undefined =
    textAlign === "start" ? "left" : textAlign === "end" ? "right" : textAlign;

  return {
    labelColor,
    borderWidth,
    control: {
      borderRadius: radius.input,
      borderWidth,
      borderColor,
      backgroundColor: disabled ? palette.s3 : palette.s2,
      color: disabled ? palette.tx3 : palette.tx,
      paddingHorizontal: spacing[4],
      ...(resolvedAlign ? { textAlign: resolvedAlign } : null),
      ...(disabled ? { opacity: 0.6 } : null),
    },
  };
}
