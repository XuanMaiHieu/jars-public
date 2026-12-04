import { Pressable, UiText } from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { collapseChildGoals, type GoalCardModel } from "./goal-card-logic";
import { GoalSubCardBody } from "./jar-goal-card-body";
import {
  GOAL_DETAIL_LABELS,
  type GoalCycleAction,
} from "./jar-goal-cycle-logic";

/** Danh sách mục tiêu dưới hũ mẹ: thu gọn "+N mục tiêu" khi có > 2 mục tiêu. */
export function CollapsibleGoalSubList({
  goals,
  onPressGoal,
  onAction,
}: {
  goals: readonly GoalCardModel[];
  onPressGoal: (goalId: string) => void;
  onAction?:
    | ((goal: GoalCardModel, action: GoalCycleAction) => void)
    | undefined;
}) {
  const [expanded, setExpanded] = useState(false);
  if (goals.length === 0) return null;
  const { visible, moreLabel } = collapseChildGoals(goals, expanded);

  return (
    <View>
      {visible.map((goal) => (
        <GoalSubCardBody
          key={goal.id}
          goal={goal}
          onPress={() => onPressGoal(goal.id)}
          onAction={onAction}
        />
      ))}
      {moreLabel ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded(true)}
          style={{ paddingHorizontal: 14, paddingBottom: 10 }}
        >
          <UiText size={13} weight={700} color="acc">
            {moreLabel}
          </UiText>
        </Pressable>
      ) : expanded && goals.length > 2 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded(false)}
          style={{ paddingHorizontal: 14, paddingBottom: 10 }}
        >
          <UiText size={13} weight={700} color="tx3">
            {GOAL_DETAIL_LABELS.collapseGoals}
          </UiText>
        </Pressable>
      ) : null}
    </View>
  );
}
