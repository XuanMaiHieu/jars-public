import { useJarsUi, useToast } from "@jars/ui/components";
import { useCreateJar, useTransferBetweenJars } from "../../data/queries";
import type { GoalSaveValues, GoalSubmitParams } from "./goal-submit-types";
import { buildGoalCreateInput } from "./jar-goal-submit-logic";
import { resolveJarVisual } from "./jar-shared";

export function useGoalCreate(p: GoalSubmitParams) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const createJar = useCreateJar();
  const transfer = useTransferBetweenJars();
  const create = async (values: GoalSaveValues) => {
    if (!p.selectedParent) return;
    const parentVisual = resolveJarVisual(p.selectedParent, palette.acc);
    const created = await createJar.mutateAsync(
      buildGoalCreateInput({
        name: p.name,
        color: parentVisual.color,
        parentId: p.selectedParent.id,
        today: p.today,
        target: p.targetVal,
        deadline: values.deadlineIso,
        feedBps: values.feedBps,
        feedMonthly: values.feedMonthly,
        renewMonths: p.renewMonths,
      }),
    );
    if (p.initVal > 0) {
      await transfer.mutateAsync({
        fromJarId: p.selectedParent.id,
        toJarId: created.id,
        amount: p.initVal,
        note: `Chuyển trước cho ${created.name}`,
      });
    }
    showToast({ message: `Đã tạo mục tiêu ${created.name}`, tone: "success" });
    p.onClose();
  };
  return { create, pending: createJar.isPending || transfer.isPending };
}
