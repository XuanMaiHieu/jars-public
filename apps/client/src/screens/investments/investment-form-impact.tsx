import type { InvestmentAsset } from "@jars/core";
import { JAR_GLYPH_COLOR, JAR_GROWTH_COLOR } from "@jars/ui";
import { UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import {
  type GrowthImpactModel,
  priceUnitLabel,
  type RealizedPnlPreview,
  signedVnd,
  vnd,
} from "./investments-logic";

/** Khối "Ảnh hưởng hũ Tăng trưởng" + Bản cũ/Bản mới (khi sửa) + xem trước lãi/lỗ chốt khi bán. */
export function InvestmentGrowthImpactCard({
  growthImpact,
  sellPnl,
  asset = "gold",
}: {
  growthImpact: GrowthImpactModel;
  sellPnl: RealizedPnlPreview | null;
  asset?: InvestmentAsset;
}) {
  const { palette } = useJarsUi();

  return (
    <View
      accessibilityLabel="Ảnh hưởng"
      style={{
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 16,
        backgroundColor: palette.s2,
        gap: 8,
      }}
    >
      {growthImpact.editComparison ? (
        <View
          style={{
            gap: 4,
            paddingBottom: 8,
            borderBottomWidth: 1,
            borderBottomColor: palette.bd,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <UiText size={13} weight={700} color="tx3">
              Bản cũ
            </UiText>
            <UiText size={13} weight={700} color="tx3">
              {growthImpact.editComparison.oldText}
            </UiText>
          </View>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <UiText size={13} weight={700}>
              Bản mới
            </UiText>
            <UiText size={13} weight={700}>
              {growthImpact.editComparison.newText}
            </UiText>
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            backgroundColor: JAR_GROWTH_COLOR,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="potted_plant" size={18} color={JAR_GLYPH_COLOR} />
        </View>
        <UiText size={13} weight={700} style={{ flex: 1 }}>
          {growthImpact.label}
        </UiText>
        {growthImpact.fromBalance !== null &&
        growthImpact.toBalance !== null ? (
          <UiText size={13} weight={700}>
            {`${vnd(growthImpact.fromBalance)} `}
            <UiText size={13} weight={700} color="tx3">
              →
            </UiText>
            {` ${vnd(growthImpact.toBalance)}`}
          </UiText>
        ) : null}
      </View>

      {sellPnl ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: palette.bd,
          }}
        >
          <UiText size={13} weight={700} color="tx2">
            Lãi/lỗ chốt{" "}
            <UiText size={12} color="tx3">
              {`(vốn TB ${vnd(sellPnl.avgCostPerChi)}/${priceUnitLabel(asset)})`}
            </UiText>
          </UiText>
          <UiText
            size={14}
            weight={700}
            color={sellPnl.realizedPnl >= 0 ? "inc" : "exp"}
          >
            {signedVnd(sellPnl.realizedPnl)}
          </UiText>
        </View>
      ) : null}

      <UiText size={12} color="tx3">
        {growthImpact.cashFootNote}
      </UiText>
    </View>
  );
}
