import { radius, spacing } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { GrowthInvestSummary } from "./growth-invest-logic";
import { tint, vnd } from "./jar-shared";

/** Dải hairline ở đáy thẻ Tăng trưởng hiển thị phần đang giữ ở Đầu tư. */
export function GrowthInvestStrip({
  summary,
  onPress,
}: {
  summary: GrowthInvestSummary;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Đang giữ ở Đầu tư ${vnd(summary.investValue)} đồng, ${summary.costPnlText}. Mở tab Đầu tư`}
      onPress={(e) => {
        e.stopPropagation();
        onPress();
      }}
      style={({ pressed }) => ({
        marginTop: 4,
        paddingTop: 10,
        paddingBottom: 2,
        paddingHorizontal: 2,
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        borderRadius: radius.sm,
        backgroundColor: pressed ? tint(palette.acc, 0.08) : "transparent",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing[2],
      })}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[2],
          flex: 1,
          minWidth: 0,
        }}
      >
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 9,
            backgroundColor: tint(palette.acc, 0.14),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="currency_exchange" size={16} color="acc" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={13} weight={700} numberOfLines={1}>
            Đang giữ ở Đầu tư
          </UiText>
          <UiText size={11} color="tx3" numberOfLines={1}>
            {summary.assetShortTags}
          </UiText>
        </View>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <View style={{ alignItems: "flex-end" }}>
          <UiText
            size={13}
            weight={700}
            color="acc"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {`${vnd(summary.investValue)} ₫`}
          </UiText>
          <UiText
            size={11}
            weight={700}
            color={summary.pnlTone}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {summary.costPnlText}
          </UiText>
        </View>
        <UiIcon name="chevron_right" size={18} color="tx3" />
      </View>
    </Pressable>
  );
}
