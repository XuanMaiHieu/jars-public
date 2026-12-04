import { useToast } from "@jars/ui/components";
import { useQueryClient } from "@tanstack/react-query";
import { useDataService } from "../../data/data-provider";
import { userMessage } from "../../data/errors";
import {
  useSkipGoalCycle,
  useUnskipGoalCycle,
} from "../../data/jar-plan-queries";
import { invalidateJarQueries } from "../../data/query-keys";
import {
  executeSkipAllOverdueCycles,
  goalCycleToastMessage,
} from "./jar-goal-cycle-actions-logic";

/** Các mutation bỏ qua / huỷ bỏ qua kỳ mục tiêu kèm toast phản hồi. */
export function useGoalCycleMutations(jarId: string) {
  const { showToast } = useToast();
  const service = useDataService();
  const qc = useQueryClient();
  const skipCycle = useSkipGoalCycle();
  const unskipCycle = useUnskipGoalCycle();
  const onError = (e: unknown) =>
    showToast({ message: userMessage(e), tone: "error" });
  const skipOne = (cycleIndex: number, label: string) => {
    skipCycle.mutate(
      { jarId, cycleIndex },
      {
        onSuccess: () =>
          showToast({
            message: goalCycleToastMessage({ kind: "skipped", label }),
            tone: "success",
          }),
        onError,
      },
    );
  };

  const skipAll = (overdue: readonly { index: number }[]) => {
    void executeSkipAllOverdueCycles(service, jarId, overdue)
      .then(() => invalidateJarQueries(qc))
      .then(() =>
        showToast({
          message: goalCycleToastMessage({ kind: "skipped-all" }),
          tone: "success",
        }),
      )
      .catch(onError);
  };

  const unskipOne = (cycleIndex: number, label: string) => {
    unskipCycle.mutate(
      { jarId, cycleIndex },
      {
        onSuccess: () =>
          showToast({
            message: goalCycleToastMessage({ kind: "unskipped", label }),
            tone: "success",
          }),
        onError,
      },
    );
  };

  return { skipOne, skipAll, unskipOne };
}
