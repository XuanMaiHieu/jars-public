import type { InvestmentAsset } from "@jars/core";
import { UiText, useJarsUi } from "@jars/ui/components";
import { TextInput, View } from "react-native";
import { useFont } from "../../fonts/font-provider";
import { formatVndDigitsInput, priceUnitLabel } from "./investments-logic";

export function InvestmentMoneyFields({
  mode,
  asset = "gold",
  priceText,
  priceHint,
  totalText,
  submitted,
  amountIssue,
  onPriceChange,
  onTotalChange,
}: {
  mode: "mua" | "ban";
  asset?: InvestmentAsset;
  priceText: string;
  priceHint: string;
  totalText: string;
  submitted: boolean;
  amountIssue?: string | undefined;
  onPriceChange: (formatted: string) => void;
  onTotalChange: (formatted: string) => void;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  const unit = priceUnitLabel(asset);

  return (
    <>
      <View style={{ gap: 8 }}>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
        >
          {`Giá / ${unit}`}
        </UiText>
        <View
          style={{
            height: 52,
            minWidth: 0,
            paddingHorizontal: 14,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: palette.s1,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <TextInput
            accessibilityLabel={`Giá mỗi ${unit}`}
            value={priceText}
            onChangeText={(raw) => onPriceChange(formatVndDigitsInput(raw))}
            keyboardType="number-pad"
            placeholder={`Nhập giá / ${unit}`}
            placeholderTextColor={palette.tx3}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              textAlign: "right",
              fontSize: 18,
              color: palette.tx,
              fontFamily: font.familyFor(700),
            }}
          />
          <UiText size={14} weight={700} color="tx3" style={{ flexShrink: 0 }}>
            ₫
          </UiText>
        </View>
        <UiText size={12} color="tx3">
          {priceHint}
        </UiText>
      </View>

      <View style={{ gap: 8 }}>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
        >
          {mode === "ban" ? "Tổng tiền nhận" : "Tổng tiền trả"}
        </UiText>
        <View
          style={{
            height: 60,
            minWidth: 0,
            paddingHorizontal: 14,
            borderRadius: 14,
            borderWidth: 2,
            borderColor: submitted && amountIssue ? palette.err : palette.acc,
            backgroundColor: palette.s1,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <TextInput
            accessibilityLabel={
              mode === "ban" ? "Tổng tiền nhận" : "Tổng tiền trả"
            }
            value={totalText}
            onChangeText={(raw) => onTotalChange(formatVndDigitsInput(raw))}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={palette.tx3}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              textAlign: "right",
              fontSize: 24,
              color: palette.tx,
              fontFamily: font.familyFor(700),
            }}
          />
          <UiText size={15} weight={700} color="tx3" style={{ flexShrink: 0 }}>
            ₫
          </UiText>
        </View>
        <UiText size={12} color="tx3">
          {asset === "silver"
            ? "Tự tính = số lượng × giá/lượng, làm tròn đồng. Sửa được cho khớp hoá đơn."
            : "Tự tính = số chỉ × giá. Sửa được cho khớp hoá đơn (phí, giá khác bảng)."}
        </UiText>
        {submitted && amountIssue ? (
          <UiText size={12} weight={700} color="err" accessibilityRole="alert">
            {amountIssue}
          </UiText>
        ) : null}
      </View>
    </>
  );
}
