import { formatVnDate, type JarView } from "@jars/core";
import { JAR_GLYPH_COLOR, JAR_GROWTH_COLOR } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { CollapsibleGoalSubList } from "./collapsible-goal-sublist";
import { GoalSubCardBody } from "./jar-goal-card-body";
import type { GoalCycleAction } from "./jar-goal-cycle-logic";
import {
  cardJarAmountSize,
  heroJarAmountSize,
  mixHex,
  resolveJarVisual,
  shortVnd,
  tint,
  vnd,
} from "./jar-shared";
import { JarSpendCardHeading } from "./jar-spend-card-heading";
import {
  buildSparklinePaths,
  type GoalCardModel,
  hasMonthlyJarIn,
  type SpendJarCardModel,
} from "./jars-logic";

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

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${jar.name} ${balanceText} đồng${monthlyInLabel}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        padding: 16,
        paddingBottom: 14,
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
          {`Bắt đầu ${formatVnDate(`${jar.startDate}T00:00:00+07:00`, "short").slice(0, 5)} · tích luỹ tự động`}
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
    </Pressable>
  );
}

export function GoalSubCard({
  goal,
  onPress,
  onAction,
}: {
  goal: GoalCardModel;
  onPress: () => void;
  onAction?:
    | ((goal: GoalCardModel, action: GoalCycleAction) => void)
    | undefined;
}) {
  return <GoalSubCardBody goal={goal} onPress={onPress} onAction={onAction} />;
}

export function SpendJarCard({
  model,
  selected = false,
  desktop = false,
  onPress,
  onPressGoal,
  onGoalAction,
  onPressCover,
}: {
  model: SpendJarCardModel;
  selected?: boolean;
  desktop?: boolean;
  onPress: () => void;
  onPressGoal: (goalId: string) => void;
  onGoalAction?:
    | ((goal: GoalCardModel, action: GoalCycleAction) => void)
    | undefined;
  onPressCover: (fromJarId: string, toJarId: string, amount: number) => void;
}) {
  const { palette } = useJarsUi();
  const { jar, donor } = model;
  const visual = resolveJarVisual(jar, palette.acc);
  const barColor = model.isNegative
    ? palette.warn
    : model.isHighRatio
      ? mixHex(palette.warn, visual.color, 0.5)
      : visual.color;

  return (
    <View
      style={{
        borderRadius: 20,
        backgroundColor: palette.s1,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? palette.acc : palette.bd,
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={model.ariaLabel}
        accessibilityState={{ selected }}
        onPress={onPress}
        style={({ pressed }) => ({
          padding: 14,
          gap: 8,
          backgroundColor: pressed ? palette.s2 : "transparent",
        })}
      >
        <JarSpendCardHeading model={model} desktop={desktop} visual={visual} />

        {desktop ? (
          <UiText size={cardJarAmountSize(model.balanceText, 22)} weight={700}>
            {model.balanceText}
          </UiText>
        ) : null}

        {model.billsCardLine ? (
          <UiText size={12} weight={700} color="tx2">
            {model.billsCardLine}
          </UiText>
        ) : null}

        <View
          style={{
            height: 6,
            borderRadius: 999,
            backgroundColor: palette.s3,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              height: 6,
              width: `${model.barPct}%`,
              borderRadius: 999,
              backgroundColor: barColor,
            }}
          />
        </View>
      </Pressable>

      {model.isNegative ? (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 14,
            paddingBottom: 12,
          }}
        >
          <UiText
            size={12}
            weight={700}
            color="tx2"
            style={{ flexGrow: 1, flexShrink: 1, minWidth: 140 }}
          >
            Tiêu trước một chút, không sao.
          </UiText>
          {donor ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Bù từ ${donor.name}`}
              onPress={() =>
                onPressCover(donor.id, jar.id, Math.abs(jar.balance))
              }
              style={({ pressed }) => ({
                minHeight: 36,
                maxWidth: "100%",
                paddingLeft: 8,
                paddingRight: 12,
                paddingVertical: 4,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: tint(palette.warn, 0.45),
                backgroundColor: mixHex(
                  palette.warn,
                  palette.s1,
                  pressed ? 0.18 : 0.08,
                ),
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              })}
            >
              <UiIcon name="swap_horiz" size={18} color="warn" />
              <UiText size={13} weight={700}>
                {`Bù từ ${donor.name}`}
              </UiText>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <CollapsibleGoalSubList
        goals={model.children}
        onPressGoal={onPressGoal}
        onAction={onGoalAction}
      />
    </View>
  );
}
