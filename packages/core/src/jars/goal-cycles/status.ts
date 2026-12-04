import type {
  GoalCycleInput,
  GoalCycleSummary,
  GoalStatusResult,
} from "./types";

/** Áp dụng đúng thứ tự sáu trạng thái hiệu lực của PRD-08 §2.6. */
export function effectiveGoalStatus(
  input: GoalCycleInput,
  summary: GoalCycleSummary,
  today: string,
): GoalStatusResult {
  const hasExcess = summary.cycles.some((cycle) => cycle.spentExcess > 0);
  if (input.status === "closed") return { status: "closed", hasExcess };
  const hasOverdueUnspent =
    input.renewMonths === null
      ? today > input.deadline &&
        (summary.cycles[0]?.spentCapped ?? 0) < input.target
      : summary.cycles.some(
          (cycle) =>
            cycle.index < summary.currentIndex &&
            !cycle.skipped &&
            cycle.spentCapped < input.target,
        );
  if (hasOverdueUnspent) return { status: "overdue-unspent", hasExcess };
  if (input.balance < 0) return { status: "needs-topup", hasExcess };
  if (
    input.renewMonths === null &&
    (summary.cycles[0]?.spentCapped ?? 0) === input.target
  ) {
    return { status: "spent-done", hasExcess };
  }
  if (summary.missing === 0) return { status: "enough-for-cycle", hasExcess };
  return { status: "saving", hasExcess };
}
