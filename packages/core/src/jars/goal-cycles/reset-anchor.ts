import { currentCycleIndex, cycleAt } from "./schedule";
import { summarizeGoalCycles } from "./summarize";
import type { GoalCycleResetInput, GoalCycleResetResult } from "./types";

/** Lập mốc/hạn mới khi sửa mục tiêu, không ghi dữ liệu. */
export function resetGoalCycleAnchor(
  input: GoalCycleResetInput,
): GoalCycleResetResult {
  const currentIndex = currentCycleIndex(
    input.deadline,
    input.renewMonths,
    input.today,
  );
  const currentCycle = cycleAt(
    input.deadline,
    input.renewMonths,
    input.cycleStart,
    currentIndex,
  );
  const cycleStart = currentIndex === 0 ? input.cycleStart : currentCycle.start;
  const deadline = input.newDeadline ?? currentCycle.deadline;
  if (deadline < input.today)
    return { ok: false, reason: "deadline-before-today" };
  if (deadline < cycleStart)
    return { ok: false, reason: "deadline-before-cycle-start" };
  const oldSummary = summarizeGoalCycles(input, input.today);
  return {
    ok: true,
    cycleStart,
    deadline,
    droppedOverdueCycles: oldSummary.cycles.filter(
      (cycle) =>
        cycle.index < currentIndex &&
        !cycle.skipped &&
        cycle.spentCapped < input.target,
    ),
  };
}
