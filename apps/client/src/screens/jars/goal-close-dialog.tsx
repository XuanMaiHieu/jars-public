import { CloseGoalSheet } from "./close-goal-sheet";
import type { GoalCardModel } from "./goal-card-logic";

/** Sheet/Popup xác nhận đóng một mục tiêu từ thẻ danh sách. */
export function GoalCloseDialog({
  goal,
  loading,
  onCancel,
  onConfirm,
}: {
  goal: GoalCardModel | null;
  loading: boolean;
  onCancel: () => void;
  onConfirm: (goal: GoalCardModel) => void;
}) {
  if (!goal) return null;
  const dest = goal.parentId
    ? {
        kind: "parent" as const,
        name: goal.parentName,
        icon: goal.parentIcon,
        color: goal.parentColor,
      }
    : {
        kind: "unallocated" as const,
        name: "Chưa chia" as const,
        icon: null,
        color: null,
      };
  return (
    <CloseGoalSheet
      visible
      name={goal.name}
      balance={goal.rawBalance}
      totalSpent={goal.totalSpent}
      dest={dest}
      loading={loading}
      onCancel={onCancel}
      onConfirm={() => onConfirm(goal)}
    />
  );
}
