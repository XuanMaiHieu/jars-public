import { Text, type TextProps, type TextStyle } from "react-native";
import type { FontWeight } from "../../tokens";
import { resolveUiColor, type UiColor } from "./ui-color";
import { type JarsUiOverrides, useJarsUi } from "./ui-context";

export interface UiTextProps extends Omit<TextProps, "style">, JarsUiOverrides {
  /** Cỡ chữ px (lấy từ `typeScale` hoặc `fontSize` trong metrics.ts). */
  size: number;
  /** Mặc định `round(size * 1.3)`. */
  lineHeight?: number | undefined;
  weight?: FontWeight | undefined;
  /** Token màu (mặc định `tx`) hoặc mã màu cố định (vd chữ trên nút danger-solid). */
  color?: UiColor | undefined;
  letterSpacing?: number | undefined;
  uppercase?: boolean | undefined;
  align?: "left" | "center" | "right" | undefined;
  /** Style bổ sung (vd `flex`, `textDecorationLine`); ghi đè style cơ bản. */
  style?: TextStyle | undefined;
}

/** Text duy nhất của `@jars/ui`: font theo lựa chọn người dùng, màu theo token. */
export function UiText({
  size,
  lineHeight,
  weight = 400,
  color = "tx",
  letterSpacing,
  uppercase,
  align,
  theme,
  fontFamily,
  style,
  ...rest
}: UiTextProps) {
  const { palette, familyFor } = useJarsUi({ theme, fontFamily });
  const family = familyFor(weight);
  return (
    <Text
      {...rest}
      style={{
        color: resolveUiColor(palette, color),
        fontSize: size,
        // Layout không phụ thuộc độ rộng chữ của riêng Nunito.
        lineHeight: lineHeight ?? Math.round(size * 1.3),
        ...(family
          ? { fontFamily: family }
          : { fontWeight: String(weight) as "400" | "600" | "700" }),
        ...(letterSpacing !== undefined ? { letterSpacing } : null),
        ...(uppercase ? { textTransform: "uppercase" as const } : null),
        ...(align ? { textAlign: align } : null),
        ...style,
      }}
    />
  );
}
