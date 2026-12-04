import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { GoalCardModel } from "./goal-card-logic";
import { type GoalCycleAction, goalActionLabel } from "./jar-goal-cycle-logic";

/** Dải nút hành động nhanh trên thẻ mục tiêu con. */
export function GoalSubCardActionsRow({
  goal,
  onAction,
}: {
  goal: GoalCardModel;
  onAction: (goal: GoalCardModel, action: GoalCycleAction) => void;
}) {
  const { palette } = useJarsUi();
  if (goal.actions.length === 0) return null;

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        paddingHorizontal: 12,
        paddingBottom: 10,
        paddingLeft: 40,
      }}
    >
      {goal.actions.map((action, index) => (
        <Pressable
          key={action}
          accessibilityRole="button"
          onPress={() => onAction(goal, action)}
          style={({ pressed }) => ({
            minHeight: 32,
            paddingHorizontal: 10,
            borderRadius: 10,
            backgroundColor: pressed ? palette.bd : palette.s1,
            justifyContent: "center",
          })}
        >
          <UiText size={12} weight={700} color={index === 0 ? "acc" : "tx2"}>
            {goalActionLabel(action, goal.parentName)}
          </UiText>
        </Pressable>
      ))}
    </View>
  );
}
