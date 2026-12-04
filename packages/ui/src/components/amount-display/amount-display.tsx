import { type StyleProp, View, type ViewStyle } from "react-native";
import { fontSize } from "../shared/metrics";
import { UiText } from "../shared/ui-text";
import {
  type AmountType,
  formatSignedDigits,
  VND_SUFFIX,
} from "./amount-format";
import { AMOUNT_INVALID_SIZE, amountFontSize } from "./amount-size";

const SUFFIX_TEXT = ` ${VND_SUFFIX}`;
export const AMOUNT_INVALID_TEXT = "Không hợp lệ";

export interface AmountDisplayProps {
  /** Chuỗi chữ số thô (vd "28000") — nhóm nghìn và dấu do component thêm. */
  digits: string;
  type: AmountType;
  accessibilityLabel?: string;
  /** Dòng biểu thức nhỏ phía trên số (vd "28.000 + 15.000"); bỏ trống = không có dòng này. */
  expression?: string | undefined;
  /** Biểu thức không hợp lệ: hiện "Không hợp lệ" màu err thay cho số. */
  invalid?: boolean | undefined;
  /** Style khung ngoài (vd `flexGrow` để chiếm chỗ trống và căn giữa). */
  style?: StyleProp<ViewStyle> | undefined;
}

/**
 * Số tiền lớn có dấu, màu thu/chi, hậu tố ₫ (canvas V2Form). Cỡ chữ chọn theo độ dài
 * chuỗi (`amountFontSize`) nên không bị cắt "…" trên web.
 */
export function AmountDisplay({
  digits,
  type,
  accessibilityLabel = "Số tiền",
  expression,
  invalid = false,
  style,
}: AmountDisplayProps) {
  const text = invalid ? AMOUNT_INVALID_TEXT : formatSignedDigits(digits, type);
  const size = invalid ? AMOUNT_INVALID_SIZE : amountFontSize(text.length);
  const spoken = invalid ? text : `${text} ${VND_SUFFIX}`;
  return (
    <View
      accessible
      accessibilityLabel={`${accessibilityLabel}: ${spoken}`}
      style={[
        {
          alignItems: "center",
          justifyContent: "center",
          paddingVertical: 6,
        },
        style,
      ]}
    >
      {expression === undefined ? null : (
        <View style={{ height: 20, justifyContent: "center" }}>
          <UiText size={15} weight={600} color="tx3" numberOfLines={1}>
            {expression}
          </UiText>
        </View>
      )}
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        <View style={{ flexShrink: 1 }}>
          <UiText
            size={size}
            lineHeight={Math.round(size * 1.15)}
            weight={700}
            color={invalid ? "err" : type === "income" ? "inc" : "exp"}
            letterSpacing={-0.42}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {text}
          </UiText>
        </View>
        {invalid ? null : (
          <UiText size={fontSize.amountSuffix} weight={700} color="tx3">
            {SUFFIX_TEXT}
          </UiText>
        )}
      </View>
    </View>
  );
}
