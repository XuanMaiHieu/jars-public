import { Dialog } from "@jars/ui/components";
import type { GoalCardModel } from "./goal-card-logic";
import { goalCloseDialogCopy } from "./jar-goal-cycle-actions-logic";

/** Hộp xác nhận đóng một mục tiêu từ thẻ danh sách. */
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
  const copy = goalCloseDialogCopy(goal.name);
  return (
    <Dialog
      visible
      title={copy.title}
      description={copy.description}
      confirmLabel={copy.confirmLabel}
      cancelLabel={copy.cancelLabel}
      loading={loading}
      onCancel={onCancel}
      onConfirm={() => onConfirm(goal)}
    />
  );
}
