import { JAR_GROWTH_COLOR } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { useRouter } from "expo-router";
import { View } from "react-native";
import type { GrowthInvestSummary } from "./growth-invest-logic";
import { tint, vnd } from "./jar-shared";
import { formatSavingJarSubline } from "./jars-logic";

/** Phần dưới số dư của hũ Tăng trưởng: hiện tỷ trọng Đầu tư nếu có, else subline thường. */
export function SavingJarSubSummary({
  summary,
  monthIn,
  loanNet,
  investNet,
  growthColor,
}: {
  summary: GrowthInvestSummary | null | undefined;
  monthIn: number;
  loanNet: number;
  investNet: number;
  growthColor?: string | undefined;
}) {
  if (!summary) {
    return (
      <UiText size={13} weight={700} color="tx2">
        {formatSavingJarSubline({ monthIn, loanNet, investNet })}
      </UiText>
    );
  }
  return (
    <SavingInvestSummary
      summary={summary}
      loanNet={loanNet}
      growthColor={growthColor}
    />
  );
}

/** Thanh tỷ trọng Tiền mặt / Đầu tư và 2 dòng hairline trong chi tiết Tăng trưởng. */
export function SavingInvestSummary({
  summary,
  loanNet,
  growthColor,
}: {
  summary: GrowthInvestSummary;
  loanNet: number;
  growthColor?: string | undefined;
}) {
  const { palette } = useJarsUi();
  const router = useRouter();
  const cashColor = growthColor ?? JAR_GROWTH_COLOR;

  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 6 }}>
        <View
          style={{
            height: 6,
            borderRadius: 999,
            backgroundColor: palette.s3,
            overflow: "hidden",
            flexDirection: "row",
            gap: summary.cashPct > 0 && summary.investPct > 0 ? 2 : 0,
          }}
        >
          {summary.cashPct > 0 ? (
            <View
              style={{
                flex: summary.cashPct,
                height: 6,
                backgroundColor: cashColor,
              }}
            />
          ) : null}
          {summary.investPct > 0 ? (
            <View
              style={{
                flex: summary.investPct,
                height: 6,
                backgroundColor: palette.acc,
              }}
            />
          ) : null}
        </View>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <LegendDot color={cashColor} label={`Tiền mặt ${summary.cashPct}%`} />
          <LegendDot
            color={palette.acc}
            label={`Đầu tư ${summary.investPct}%`}
          />
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Đã đổi sang Đầu tư ${vnd(summary.investValue)} đồng. Mở tab Đầu tư`}
        onPress={() => router.push("/(tabs)/dau-tu")}
        style={({ pressed }) => ({
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: palette.bd,
          backgroundColor: pressed ? tint(palette.acc, 0.08) : "transparent",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        })}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={13} weight={700}>
            Đã đổi sang Đầu tư
          </UiText>
          <UiText size={11} color="tx3" numberOfLines={1}>
            {summary.assetBreakdownText}
          </UiText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <View style={{ alignItems: "flex-end" }}>
            <UiText
              size={14}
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

      <View
        style={{
          paddingTop: 10,
          borderTopWidth: 1,
          borderTopColor: palette.bd,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <UiText size={13} weight={700} color="tx2">
          Tổng Tăng trưởng (gồm đầu tư)
        </UiText>
        <UiText
          size={14}
          weight={700}
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {`${vnd(summary.totalWithInvest)} ₫`}
        </UiText>
      </View>

      {loanNet !== 0 ? (
        <UiText size={12} color="tx3">
          {`Mượn · nợ: ${vnd(loanNet)} ₫`}
        </UiText>
      ) : null}
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: color,
        }}
      />
      <UiText size={11} weight={700} color="tx3">
        {label}
      </UiText>
    </View>
  );
}
