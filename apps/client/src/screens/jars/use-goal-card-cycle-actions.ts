import { useToast } from "@jars/ui/components";
import { useQueryClient } from "@tanstack/react-query";
import { useDataService } from "../../data/data-provider";
import { userMessage } from "../../data/errors";
import { useSkipGoalCycle } from "../../data/jar-plan-queries";
import { invalidateJarQueries } from "../../data/query-keys";
import type { GoalCardModel } from "./goal-card-logic";
import {
  executeSkipAllOverdueCycles,
  goalCycleToastMessage,
} from "./jar-goal-cycle-actions-logic";

export function useGoalCardCycleActions() {
  const { showToast } = useToast();
  const service = useDataService();
  const qc = useQueryClient();
  const skipCycle = useSkipGoalCycle();
  const onError = (e: unknown) =>
    showToast({ message: userMessage(e), tone: "error" });
  const skipOne = (goal: GoalCardModel) => {
    if (goal.firstOverdueIndex === null) return;
    skipCycle.mutate(
      { jarId: goal.id, cycleIndex: goal.firstOverdueIndex },
      {
        onSuccess: () =>
          showToast({
            message: goalCycleToastMessage({ kind: "skipped" }),
            tone: "success",
          }),
        onError,
      },
    );
  };
  const skipAll = (goal: GoalCardModel) => {
    if (goal.overdueIndices.length === 0) return;
    const overdue = goal.overdueIndices.map((index) => ({ index }));
    void executeSkipAllOverdueCycles(service, goal.id, overdue)
      .then(() => invalidateJarQueries(qc))
      .then(() =>
        showToast({
          message: goalCycleToastMessage({ kind: "skipped-all" }),
          tone: "success",
        }),
      )
      .catch(onError);
  };
  return { skipOne, skipAll };
}
