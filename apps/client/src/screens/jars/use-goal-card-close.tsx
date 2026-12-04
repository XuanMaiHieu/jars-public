import { useToast } from "@jars/ui/components";
import { useState } from "react";
import { userMessage } from "../../data/errors";
import { useUpdateJar } from "../../data/queries";
import type { GoalCardModel } from "./goal-card-logic";
import { GoalCloseDialog } from "./goal-close-dialog";
import { goalCycleToastMessage } from "./jar-goal-cycle-actions-logic";

export function useGoalCardClose() {
  const { showToast } = useToast();
  const updateJar = useUpdateJar();
  const [closingGoal, setClosingGoal] = useState<GoalCardModel | null>(null);
  const confirmCloseGoal = (goal: GoalCardModel) => {
    updateJar.mutate(
      { id: goal.id, patch: { status: "closed" } },
      {
        onSuccess: () => {
          showToast({
            message: goalCycleToastMessage({ kind: "closed", name: goal.name }),
            tone: "success",
          });
          setClosingGoal(null);
        },
        onError: (e) => {
          setClosingGoal(null);
          showToast({ message: userMessage(e), tone: "error" });
        },
      },
    );
  };
  const dialog = (
    <GoalCloseDialog
      goal={closingGoal}
      loading={updateJar.isPending}
      onCancel={() => setClosingGoal(null)}
      onConfirm={confirmCloseGoal}
    />
  );
  return { openCloseDialog: setClosingGoal, dialog };
}
