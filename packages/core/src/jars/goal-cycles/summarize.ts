import { assignPreparedGoalSpends } from "./assign-spends";
import { currentCycleIndex, cycleAt } from "./schedule";
import { prepareGoalCycleSpends } from "./spend-context";
import type { GoalCycleInput, GoalCycleLine, GoalCycleSummary } from "./types";

function allocateSaved(
  input: GoalCycleInput,
  lines: GoalCycleLine[],
): { excessBalance: number; shortfallFromBalance: number } {
  let balance = Math.max(0, input.balance);
  for (const line of lines) {
    if (line.skipped) continue;
    const saved = Math.min(balance, input.target - line.spentCapped);
    line.savedAllocated = saved;
    line.missing = input.target - line.spentCapped - saved;
    balance -= saved;
  }
  return {
    excessBalance: balance,
    shortfallFromBalance: Math.max(0, -input.balance),
  };
}

function addBalanceDebt(lines: GoalCycleLine[], debt: number): void {
  const oldest = lines.find((line) => !line.skipped);
  if (oldest !== undefined) oldest.missing += debt;
}

function cycleLines(
  input: GoalCycleInput,
  highestIndex: number,
  skipped: ReadonlySet<number>,
  assigned: ReturnType<typeof assignPreparedGoalSpends>,
): GoalCycleLine[] {
  const lines: GoalCycleLine[] = [];
  for (let index = 0; index <= highestIndex; index += 1) {
    const cycle = cycleAt(
      input.deadline,
      input.renewMonths,
      input.cycleStart,
      index,
    );
    lines.push({
      index,
      deadline: cycle.deadline,
      skipped: skipped.has(index),
      spentCapped: assigned.capped.get(index) ?? 0,
      spentExcess: assigned.excess.get(index) ?? 0,
      prepaid: assigned.prepaid.get(index) ?? 0,
      savedAllocated: 0,
      missing: 0,
    });
  }
  return lines;
}

function summarizeAmounts(
  input: GoalCycleInput,
  lines: GoalCycleLine[],
): Pick<
  GoalCycleSummary,
  "needed" | "spent" | "progress" | "missing" | "excessBalance"
> {
  const { excessBalance, shortfallFromBalance } = allocateSaved(input, lines);
  addBalanceDebt(lines, shortfallFromBalance);
  const needed = lines.filter((line) => !line.skipped).length * input.target;
  const spent = lines.reduce((sum, line) => sum + line.spentCapped, 0);
  const progress = input.balance + spent;
  return {
    excessBalance,
    needed,
    spent,
    progress,
    missing: Math.max(0, needed - progress),
  };
}

/** Tổng hợp tiền cần, chi theo kỳ và số dư FIFO của một mục tiêu. */
export function summarizeGoalCycles(
  input: GoalCycleInput,
  today: string,
): GoalCycleSummary {
  const currentIndex = currentCycleIndex(
    input.deadline,
    input.renewMonths,
    today,
  );
  const context = prepareGoalCycleSpends(input, today, currentIndex);
  const assigned = assignPreparedGoalSpends(input, context, currentIndex);
  const highestIndex = Math.max(currentIndex, assigned.highestIndex);
  const lines = cycleLines(input, highestIndex, context.skipped, assigned);
  const amounts = summarizeAmounts(input, lines);
  const overdue = lines.find(
    (line) => !line.skipped && line.index < currentIndex && line.missing > 0,
  );
  return {
    currentIndex,
    highestIndex,
    ...amounts,
    priorityDeadline:
      overdue?.deadline ??
      cycleAt(input.deadline, input.renewMonths, input.cycleStart, currentIndex)
        .deadline,
    cycles: lines,
  };
}

/** Phần tiền còn có thể nạp vào mục tiêu theo công thức PRD-08 §2.5. */
export function goalRoom(input: GoalCycleInput, today: string): number {
  return summarizeGoalCycles(input, today).missing;
}
