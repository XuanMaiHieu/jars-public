import type { GoalCardModel } from "./goal-card-logic";
import type { GoalCycleAction } from "./jar-goal-cycle-logic";
import { useGoalCardClose } from "./use-goal-card-close";
import { useGoalCardCycleActions } from "./use-goal-card-cycle-actions";
import { useGoalCardNavigation } from "./use-goal-card-navigation";

/** Điều phối các nút hành động nhanh trên thẻ mục tiêu (6 bậc trạng thái). */
export function useGoalCardActions() {
  const nav = useGoalCardNavigation();
  const cycle = useGoalCardCycleActions();
  const close = useGoalCardClose();
  const handleCardAction = (goal: GoalCardModel, action: GoalCycleAction) => {
    if (action === "record-spend") return nav.openSpendForm(goal.id);
    if (action === "change-feed") return nav.openEdit(goal);
    if (action === "top-up-from-parent") return nav.openTopUp(goal);
    if (action === "close") return close.openCloseDialog(goal);
    if (action === "skip-cycle") return cycle.skipOne(goal);
    if (action === "skip-all-overdue") return cycle.skipAll(goal);
  };
  return {
    handleCardAction,
    openSpendForm: nav.openSpendForm,
    dialog: close.dialog,
  };
}
