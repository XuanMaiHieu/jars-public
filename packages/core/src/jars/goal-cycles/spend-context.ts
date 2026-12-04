import { cycleDeadline } from "./schedule";
import type { GoalCycleInput, GoalCycleSpend } from "./types";

export interface IndexedGoalCycleSpend extends GoalCycleSpend {
  cycleIndex: number;
}

export interface GoalCycleSpendContext {
  spends: readonly IndexedGoalCycleSpend[];
  skipped: ReadonlySet<number>;
}

function validSpends(
  input: GoalCycleInput,
  today: string,
): readonly GoalCycleSpend[] {
  return input.spends
    .filter((spend) => spend.date >= input.cycleStart && spend.date <= today)
    .slice()
    .sort(
      (left, right) =>
        Date.parse(left.occurredAt) - Date.parse(right.occurredAt) ||
        left.id.localeCompare(right.id),
    );
}

function skippedIndices(
  input: GoalCycleInput,
  spentCycles: ReadonlySet<number>,
  highestIndex: number,
): ReadonlySet<number> {
  const skipped = new Set<number>();
  if (input.renewMonths === null) return skipped;
  const markedDeadlines = new Set(
    input.skips
      .filter((skip) => skip.cycleStart === input.cycleStart)
      .map((skip) => skip.cycleDeadline),
  );
  for (let index = 0; index <= highestIndex; index += 1) {
    const deadline = cycleDeadline(input.deadline, input.renewMonths, index);
    if (markedDeadlines.has(deadline) && !spentCycles.has(index))
      skipped.add(index);
  }
  return skipped;
}

function indexSpends(
  input: GoalCycleInput,
  spends: readonly GoalCycleSpend[],
): readonly IndexedGoalCycleSpend[] {
  if (input.renewMonths === null) {
    return spends.map((spend) => ({ ...spend, cycleIndex: 0 }));
  }
  let cycleIndex = 0;
  let deadline = input.deadline;
  return spends.map((spend) => {
    while (spend.date > deadline) {
      cycleIndex += 1;
      deadline = cycleDeadline(input.deadline, input.renewMonths, cycleIndex);
    }
    return { ...spend, cycleIndex };
  });
}

/** Lọc/sắp chi và lập chỉ mục skip một lần cho cả phép tính kỳ. */
export function prepareGoalCycleSpends(
  input: GoalCycleInput,
  today: string,
  highestIndex: number,
): GoalCycleSpendContext {
  const spends = indexSpends(input, validSpends(input, today));
  const spentCycles = new Set(spends.map((spend) => spend.cycleIndex));
  return {
    spends,
    skipped: skippedIndices(input, spentCycles, highestIndex + 1),
  };
}
