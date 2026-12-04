import type { InvestmentView } from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { PriceResult } from "../../data/price-api";
import { mixHex } from "../jars/jar-shared";
import { buildPositionDisplay } from "./investments-logic";

/** Thẻ vị thế vàng trên mobile (`V2DauTu.dc.html`). */
export function PositionMobileCard({
  position,
  quotes,
  onPress,
}: {
  position: InvestmentView;
  quotes: readonly PriceResult[];
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  const d = buildPositionDisplay(position, quotes);
  const isSilver = d.asset === "silver";
  const accentColor = isSilver ? palette.silver : palette.gold;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={d.ariaLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        padding: 14,
        borderRadius: 20,
        backgroundColor: pressed ? palette.s2 : palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 10,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: mixHex(accentColor, palette.s3, 0.22),
          }}
        >
          <UiIcon name={d.icon} size={22} color={accentColor} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <UiText size={15} weight={700} numberOfLines={1}>
            {d.productLabel}
          </UiText>
          {isSilver ? (
            <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
              {d.mobileSubText}
            </UiText>
          ) : (
            <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
              {`${d.providerLabel} · đang giữ `}
              <UiText size={12} weight={700} color="tx">
                {d.heldText}
              </UiText>
            </UiText>
          )}
        </View>
        <View style={{ alignItems: "flex-end", gap: 1 }}>
          <UiText size={17} weight={700} numberOfLines={1}>
            {d.valueText}
          </UiText>
          {d.plText !== "" ? (
            <UiText size={13} weight={700} color={d.plColor} numberOfLines={1}>
              {d.plText}
            </UiText>
          ) : null}
          {d.staleLabel ? (
            <UiText size={11} weight={700} color="warn" numberOfLines={1}>
              {d.staleLabel}
            </UiText>
          ) : null}
        </View>
      </View>

      <View
        style={{
          flexDirection: "row",
          gap: 6,
          paddingVertical: 8,
          paddingHorizontal: 10,
          borderRadius: 12,
          backgroundColor: palette.s2,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <UiText size={11} weight={700} color="tx3" numberOfLines={1}>
            {isSilver ? "Đang giữ" : "Vốn"}
          </UiText>
          <UiText size={13} weight={700} numberOfLines={1}>
            {isSilver ? d.heldText : d.costText}
          </UiText>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <UiText size={11} weight={700} color="tx3" numberOfLines={1}>
            {`Vốn TB/${d.unitLabel}`}
          </UiText>
          <UiText size={13} weight={700} numberOfLines={1}>
            {d.avgCostText}
          </UiText>
        </View>
        <View
          style={{
            flex: 1,
            minWidth: 0,
            gap: 1,
            alignItems: "flex-end",
          }}
        >
          <UiText size={11} weight={700} color="tx3" numberOfLines={1}>
            {`Mua vào/${d.unitLabel}`}
          </UiText>
          <UiText
            size={13}
            weight={700}
            color={d.noPrice ? "tx3" : d.staleLabel ? "warn" : "tx"}
            numberOfLines={1}
          >
            {d.buyPriceText}
          </UiText>
        </View>
      </View>
    </Pressable>
  );
}
