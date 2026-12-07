import { formatVnDate, type JarView } from "@jars/core";
import { JAR_GLYPH_COLOR, JAR_GROWTH_COLOR } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { useRouter } from "expo-router";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useInvestmentOverview } from "../../data/investment-queries";
import { buildGrowthInvestSummary } from "./growth-invest-logic";
import { GrowthInvestStrip } from "./growth-invest-strip";
import { heroJarAmountSize, mixHex, shortVnd, tint, vnd } from "./jar-shared";
import { buildSparklinePaths, hasMonthlyJarIn } from "./jars-logic";

/** Thẻ Tăng trưởng (`V2Hu` / `V2TangTruongDauTu`), kèm dải Đầu tư khi đang giữ vàng·bạc. */
export function GrowthHeroCard({
  jar,
  selected = false,
  sparkValues,
  onPress,
}: {
  jar: JarView;
  selected?: boolean;
  sparkValues?: readonly number[] | undefined;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  const router = useRouter();
  const investQuery = useInvestmentOverview();
  const investSummary = buildGrowthInvestSummary(jar.balance, investQuery.data);

  const growthColor = jar.color ?? JAR_GROWTH_COLOR;
  const balanceText = vnd(jar.balance);
  const monthlyInLabel = hasMonthlyJarIn(jar.monthIn)
    ? `, thêm ${shortVnd(jar.monthIn)} tháng này`
    : "";
  const balanceSize = heroJarAmountSize(balanceText, 32);
  const spark = buildSparklinePaths(
    sparkValues && sparkValues.length >= 2
      ? sparkValues
      : [Math.max(0, jar.balance - jar.monthIn), jar.balance],
  );
  const dateLabel = formatVnDate(
    `${jar.startDate}T00:00:00+07:00`,
    "short",
  ).slice(0, 5);
  const subline = investSummary
    ? `Tiền mặt · bắt đầu ${dateLabel}`
    : `Bắt đầu ${dateLabel} · tích luỹ tự động`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${jar.name} ${balanceText} đồng${monthlyInLabel}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        padding: 16,
        paddingBottom: investSummary ? 12 : 14,
        borderRadius: 22,
        backgroundColor: mixHex(growthColor, palette.s1, pressed ? 0.16 : 0.1),
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? palette.acc : tint(growthColor, 0.35),
        gap: 6,
      })}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 10,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            flexGrow: 1,
            flexShrink: 1,
            minWidth: 140,
          }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: growthColor,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiIcon
              name={jar.icon ?? "potted_plant"}
              size={20}
              color={JAR_GLYPH_COLOR}
            />
          </View>
          <UiText size={15} weight={700} style={{ flexShrink: 1 }}>
            {jar.name}
          </UiText>
        </View>
        {hasMonthlyJarIn(jar.monthIn) ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              maxWidth: "100%",
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: tint(palette.inc, 0.16),
            }}
          >
            <UiIcon name="trending_up" size={16} color="inc" />
            <UiText size={13} weight={700} color="inc">
              {`+${shortVnd(jar.monthIn)} tháng này`}
            </UiText>
          </View>
        ) : null}
      </View>

      <View
        style={{
          marginTop: 4,
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "baseline",
          gap: 4,
        }}
      >
        <UiText
          size={balanceSize}
          lineHeight={Math.round(balanceSize * 1.2)}
          weight={700}
        >
          {balanceText}
        </UiText>
        <UiText size={16} weight={700} color="tx3">
          ₫
        </UiText>
      </View>

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <UiText
          size={12}
          weight={700}
          color="tx2"
          style={{ flex: 1, minWidth: 140 }}
        >
          {subline}
        </UiText>

        <Svg width={112} height={34} viewBox="0 0 112 34">
          <Path d={spark.areaD} fill={growthColor} fillOpacity={0.16} />
          <Path
            d={spark.lineD}
            stroke={growthColor}
            strokeWidth={2.25}
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <Circle
            cx={spark.endX}
            cy={spark.endY}
            r={3.5}
            fill={growthColor}
            stroke={palette.s1}
            strokeWidth={2}
          />
        </Svg>
      </View>

      {investSummary ? (
        <GrowthInvestStrip
          summary={investSummary}
          onPress={() => router.push("/(tabs)/dau-tu")}
        />
      ) : null}
    </Pressable>
  );
}
