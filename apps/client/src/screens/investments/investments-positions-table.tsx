import type { InvestmentOverview } from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { PriceResult } from "../../data/price-api";
import { mixHex } from "../jars/jar-shared";
import {
  buildPositionDisplay,
  signedVnd,
  summarizeAsset,
} from "./investments-logic";

/** Bảng vị thế trên desktop (`V2DesktopDauTu.dc.html`). */
export function PositionsDesktopTable({
  overview,
  quotes,
  onSelectPosition,
}: {
  overview: InvestmentOverview;
  quotes: readonly PriceResult[];
  onSelectPosition: (id: string) => void;
}) {
  const { palette } = useJarsUi();
  const goldPositions = overview.positions.filter((p) => p.asset === "gold");
  const silverPositions = overview.positions.filter(
    (p) => p.asset === "silver",
  );
  const groups = (
    [
      {
        key: "gold" as const,
        label: "Vàng",
        color: palette.gold,
        rows: goldPositions,
        sum: summarizeAsset(overview.positions, "gold"),
      },
      {
        key: "silver" as const,
        label: "Bạc",
        color: palette.silver,
        rows: silverPositions,
        sum: summarizeAsset(overview.positions, "silver"),
      },
    ] as const
  ).filter((g) => g.rows.length > 0);

  return (
    <View
      accessibilityLabel="Bảng vị thế"
      style={{
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          paddingHorizontal: 18,
          paddingVertical: 14,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderBottomColor: palette.bd,
        }}
      >
        <UiText size={15} weight={700}>
          {`Vị thế · ${overview.positions.length}`}
        </UiText>
        <UiText size={12} weight={700} color="tx3">
          Bấm một dòng để xem lịch sử mua/bán
        </UiText>
      </View>

      <View
        style={{
          flexDirection: "row",
          gap: 12,
          paddingHorizontal: 18,
          paddingVertical: 10,
        }}
      >
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
          style={{ flex: 1.8, minWidth: 190 }}
        >
          Sản phẩm · hãng
        </UiText>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
          align="right"
          style={{ flex: 1 }}
        >
          Đang giữ
        </UiText>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
          align="right"
          style={{ flex: 1 }}
        >
          Vốn
        </UiText>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
          align="right"
          style={{ flex: 1 }}
        >
          Mua vào
        </UiText>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
          align="right"
          style={{ flex: 1 }}
        >
          Giá trị
        </UiText>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
          align="right"
          style={{ flex: 1.3 }}
        >
          Lãi/lỗ
        </UiText>
      </View>

      {groups.map((group) => {
        const groupPlText =
          group.sum.pnl !== null ? ` · ${signedVnd(group.sum.pnl)}` : "";
        return (
          <View key={group.key}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 18,
                paddingVertical: 8,
                borderTopWidth: 1,
                borderTopColor: palette.bd,
                backgroundColor: palette.s2,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  backgroundColor: group.color,
                }}
              />
              <UiText
                size={12}
                weight={700}
                color="tx2"
                uppercase
                letterSpacing={0.5}
              >
                {`${group.label} · ${group.rows.length} vị thế${groupPlText}`}
              </UiText>
            </View>
            {group.rows.map((pos) => {
              const d = buildPositionDisplay(pos, quotes);
              const accentColor =
                d.asset === "silver" ? palette.silver : palette.gold;
              return (
                <Pressable
                  key={pos.id}
                  accessibilityRole="button"
                  accessibilityLabel={d.ariaLabel}
                  onPress={() => onSelectPosition(pos.id)}
                  style={({ pressed, hovered }) => ({
                    flexDirection: "row",
                    gap: 12,
                    alignItems: "center",
                    minHeight: 60,
                    paddingHorizontal: 18,
                    paddingVertical: 8,
                    borderTopWidth: 1,
                    borderTopColor: palette.bd,
                    backgroundColor:
                      pressed || hovered ? palette.s2 : "transparent",
                  })}
                >
                  <View
                    style={{
                      flex: 1.8,
                      minWidth: 190,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 12,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: mixHex(accentColor, palette.s3, 0.22),
                      }}
                    >
                      <UiIcon name={d.icon} size={20} color={accentColor} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <UiText size={14} weight={700} numberOfLines={1}>
                        {d.productLabel}
                      </UiText>
                      <UiText size={12} color="tx3" numberOfLines={1}>
                        {d.providerLabel}
                      </UiText>
                    </View>
                  </View>
                  <View style={{ flex: 1, alignItems: "flex-end" }}>
                    <UiText size={14} weight={700} numberOfLines={1}>
                      {d.heldPrimaryText}
                    </UiText>
                    {d.heldSecondaryText ? (
                      <UiText size={12} color="tx3" numberOfLines={1}>
                        {d.heldSecondaryText}
                      </UiText>
                    ) : null}
                  </View>
                  <View style={{ flex: 1, alignItems: "flex-end" }}>
                    <UiText size={14} weight={700} numberOfLines={1}>
                      {d.costText}
                    </UiText>
                    <UiText size={12} color="tx3" numberOfLines={1}>
                      {`TB ${d.avgCostText}/${d.unitLabel}`}
                    </UiText>
                  </View>
                  <View style={{ flex: 1, alignItems: "flex-end" }}>
                    <UiText
                      size={14}
                      weight={700}
                      color={d.noPrice ? "tx3" : d.staleLabel ? "warn" : "tx"}
                      numberOfLines={1}
                    >
                      {d.buyPriceText}
                    </UiText>
                    {d.staleLabel ? (
                      <UiText
                        size={11}
                        weight={700}
                        color="warn"
                        numberOfLines={1}
                      >
                        {d.staleLabel}
                      </UiText>
                    ) : !d.noPrice ? (
                      <UiText size={12} color="tx3" numberOfLines={1}>
                        {`/${d.unitLabel}`}
                      </UiText>
                    ) : null}
                  </View>
                  <UiText
                    size={14}
                    weight={700}
                    align="right"
                    style={{ flex: 1 }}
                    numberOfLines={1}
                  >
                    {d.valueText}
                  </UiText>
                  <UiText
                    size={14}
                    weight={700}
                    color={d.plColor}
                    align="right"
                    style={{ flex: 1.3 }}
                    numberOfLines={1}
                  >
                    {d.plText}
                  </UiText>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}
