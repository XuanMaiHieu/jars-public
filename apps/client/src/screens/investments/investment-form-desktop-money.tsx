import { UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import type { MutableRefObject } from "react";
import { TextInput, View } from "react-native";
import { useFont } from "../../fonts/font-provider";
import { DateTimeFields } from "../transaction-form/date-time-fields";
import { formatVndDigitsInput, priceUnitLabel } from "./investments-logic";
import type { InvestmentFormController } from "./use-investment-form";

export function InvestmentFormDesktopMoney({
  f,
  noteFocusedRef,
}: {
  f: InvestmentFormController;
  noteFocusedRef: MutableRefObject<boolean>;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  const unit = priceUnitLabel(f.asset);
  const moneyInputStyle = {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    textAlign: "right" as const,
    color: palette.tx,
    fontFamily: font.familyFor(700),
  };
  return (
    <View
      style={{
        padding: 20,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 16,
      }}
    >
      <View style={{ flexDirection: "row", gap: 16, minWidth: 0 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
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
              backgroundColor: palette.s2,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            <TextInput
              accessibilityLabel={`Giá mỗi ${unit}`}
              value={f.priceText}
              onChangeText={(raw) =>
                f.handlePriceChange(formatVndDigitsInput(raw))
              }
              keyboardType="number-pad"
              placeholder={`Nhập giá / ${unit}`}
              placeholderTextColor={palette.tx3}
              style={{ ...moneyInputStyle, fontSize: 18 }}
            />
            <UiText
              size={14}
              weight={700}
              color="tx3"
              style={{ flexShrink: 0 }}
            >
              ₫
            </UiText>
          </View>
          <UiText size={11} weight={600} color="tx3">
            {f.priceHint}
          </UiText>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <UiText
            size={12}
            weight={700}
            color="tx3"
            uppercase
            letterSpacing={0.5}
          >
            {f.mode === "ban" ? "Tổng tiền nhận" : "Tổng tiền trả"}
          </UiText>
          <View
            style={{
              height: 52,
              minWidth: 0,
              paddingHorizontal: 14,
              borderRadius: 14,
              borderWidth: 1,
              borderColor:
                f.submitted && f.formIssues.amount ? palette.err : palette.bd,
              backgroundColor: palette.s2,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            <TextInput
              accessibilityLabel={
                f.mode === "ban" ? "Tổng tiền nhận" : "Tổng tiền trả"
              }
              value={f.totalText}
              onChangeText={(raw) =>
                f.handleTotalChange(formatVndDigitsInput(raw))
              }
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={palette.tx3}
              style={{ ...moneyInputStyle, fontSize: 20 }}
            />
            <UiText
              size={14}
              weight={700}
              color="tx3"
              style={{ flexShrink: 0 }}
            >
              ₫
            </UiText>
          </View>
          <UiText size={11} weight={600} color="tx3">
            {f.asset === "silver"
              ? "Tự tính = số lượng × giá/lượng, làm tròn đồng. Sửa được cho khớp hoá đơn."
              : "Tự tính = số chỉ × giá. Sửa được cho khớp hoá đơn."}
          </UiText>
          {f.submitted && f.formIssues.amount ? (
            <UiText
              size={12}
              weight={700}
              color="err"
              accessibilityRole="alert"
            >
              {f.formIssues.amount}
            </UiText>
          ) : null}
        </View>
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minWidth: 0,
        }}
      >
        <View style={{ width: 348, flexShrink: 0 }}>
          <DateTimeFields
            value={f.occurredAt}
            nowVnIso={f.nowVn}
            rootRef={f.rootRef}
            onOpen={(kind, anchor) => f.setOverlay({ kind, anchor })}
          />
        </View>
        <View
          style={{
            flex: 1,
            minWidth: 0,
            height: 48,
            paddingHorizontal: 12,
            borderRadius: 14,
            backgroundColor: palette.s2,
            borderWidth: 1,
            borderColor: palette.bd,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          <UiIcon name="notes" size={20} color="tx3" />
          <TextInput
            accessibilityLabel="Ghi chú"
            placeholder="Ghi chú (tuỳ chọn)"
            placeholderTextColor={palette.tx3}
            value={f.note}
            onChangeText={f.setNote}
            onFocus={() => {
              noteFocusedRef.current = true;
            }}
            onBlur={() => {
              noteFocusedRef.current = false;
            }}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              fontSize: 14,
              color: palette.tx,
              fontFamily: font.familyFor(700),
            }}
          />
        </View>
      </View>
    </View>
  );
}
