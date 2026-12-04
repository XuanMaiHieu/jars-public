import { useToast } from "@jars/ui/components";
import { useUpdateJar } from "../../data/queries";
import type { GoalSaveValues, GoalSubmitParams } from "./goal-submit-types";
import { buildGoalUpdatePatch } from "./jar-goal-submit-logic";

export function useGoalUpdate(p: GoalSubmitParams) {
  const { showToast } = useToast();
  const updateJar = useUpdateJar();
  const update = async (values: GoalSaveValues) => {
    if (!p.editId) return;
    await updateJar.mutateAsync({
      id: p.editId,
      patch: buildGoalUpdatePatch({
        name: p.name,
        target: p.targetVal,
        deadline: values.deadlineIso,
        deadlineChanged: values.deadlineIso !== p.initialDeadlineIso,
        feedBps: values.feedBps,
        feedMonthly: values.feedMonthly,
        renewMonths: p.renewMonths,
      }),
    });
    showToast({ message: "Đã cập nhật mục tiêu", tone: "success" });
    p.onClose();
  };
  return { update, pending: updateJar.isPending };
}
