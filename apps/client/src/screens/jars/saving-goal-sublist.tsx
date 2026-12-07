import type { JarView } from "@jars/core";
import { CollapsibleGoalSubList } from "./collapsible-goal-sublist";
import { buildGoalCardModel, type GoalCardModel } from "./goal-card-logic";
import type { GoalCycleAction } from "./jar-goal-cycle-logic";

/** Danh sách mục tiêu con dưới hũ tích luỹ trên màn Hũ. */
export function SavingGoalSubList({
  savingJar,
  onPressGoal,
  onAction,
}: {
  savingJar: JarView;
  onPressGoal: (goalId: string) => void;
  onAction: (goal: GoalCardModel, action: GoalCycleAction) => void;
}) {
  if (savingJar.children.length === 0) return null;
  const goals = savingJar.children.map((g) =>
    buildGoalCardModel(g, undefined, savingJar.name, {
      icon: savingJar.icon,
      color: savingJar.color,
    }),
  );
  return (
    <CollapsibleGoalSubList
      goals={goals}
      onPressGoal={onPressGoal}
      onAction={onAction}
    />
  );
}
