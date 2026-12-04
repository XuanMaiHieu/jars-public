import { type FontWeight, typeScale } from "@jars/ui";
import { Text, type TextProps } from "react-native";
import { useFont } from "../fonts/font-provider";

export interface AppTextProps extends TextProps {
  variant?: keyof typeof typeScale;
  weight?: FontWeight;
  /** Dùng font khác font đang chọn (vd xem trước trong danh sách font). */
  fontFamily?: string | undefined;
}

/** Text chuẩn của app: cỡ chữ theo token, font theo lựa chọn của người dùng. */
export function AppText({
  variant = "body",
  weight = 400,
  fontFamily,
  className,
  style,
  ...rest
}: AppTextProps) {
  const font = useFont();
  const t = typeScale[variant];
  return (
    <Text
      className={`text-tx ${className ?? ""}`}
      style={[
        {
          fontFamily: fontFamily ?? font.familyFor(weight),
          fontSize: t.size,
          lineHeight: t.lineHeight,
        },
        style,
      ]}
      {...rest}
    />
  );
}
