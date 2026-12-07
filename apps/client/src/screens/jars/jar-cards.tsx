import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { CollapsibleGoalSubList } from "./collapsible-goal-sublist";
import { GoalSubCardBody } from "./jar-goal-card-body";
import type { GoalCycleAction } from "./jar-goal-cycle-logic";
import {
  cardJarAmountSize,
  mixHex,
  resolveJarVisual,
  tint,
} from "./jar-shared";
import { JarSpendCardHeading } from "./jar-spend-card-heading";
import type { GoalCardModel, SpendJarCardModel } from "./jars-logic";

export { GrowthHeroCard } from "./growth-hero-card";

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
