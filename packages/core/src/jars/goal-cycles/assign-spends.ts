import { currentCycleIndex } from "./schedule";
import {
  type GoalCycleSpendContext,
  prepareGoalCycleSpends,
} from "./spend-context";
import type { GoalCycleInput } from "./types";

export interface AssignedSpends {
  capped: Map<number, number>;
  excess: Map<number, number>;
  prepaid: Map<number, number>;
  highestIndex: number;
}

function add(map: Map<number, number>, index: number, amount: number): void {
  map.set(index, (map.get(index) ?? 0) + amount);
}

function nextEligibleIndices(
  skipped: ReadonlySet<number>,
  highestIndex: number,
): readonly number[] {
  const next = Array<number>(highestIndex + 2).fill(highestIndex + 1);
  for (let index = highestIndex; index >= 0; index -= 1) {
    next[index] = skipped.has(index)
      ? (next[index + 1] ?? highestIndex + 1)
      : index;
  }
  return next;
}

function fillOldestCycles(
  assigned: AssignedSpends,
  nextEligible: readonly number[],
  oldest: number,
  latest: number,
  amount: number,
  target: number,
): { amount: number; oldest: number; lastIndex: number } {
  let remaining = amount;
  let cursor = oldest;
  let lastIndex = latest;
  while (cursor <= latest && remaining > 0) {
    const index = nextEligible[cursor] ?? latest + 1;
    if (index > latest) break;
    const filled = Math.min(
      remaining,
      target - (assigned.capped.get(index) ?? 0),
    );
    if (filled > 0) add(assigned.capped, index, filled);
    remaining -= filled;
    lastIndex = index;
    cursor = (assigned.capped.get(index) ?? 0) >= target ? index + 1 : index;
  }
  return { amount: remaining, oldest: cursor, lastIndex };
}

/** Xếp chi FIFO bằng con trỏ kỳ cũ nhất chưa đủ. */
export function assignPreparedGoalSpends(
  input: GoalCycleInput,
  context: GoalCycleSpendContext,
  highestEligibleIndex: number,
): AssignedSpends {
  const assigned: AssignedSpends = {
    capped: new Map(),
    excess: new Map(),
    prepaid: new Map(),
    highestIndex: 0,
  };
  const nextEligible = nextEligibleIndices(
    context.skipped,
    highestEligibleIndex + 1,
  );
  let oldest = nextEligible[0] ?? 0;
  for (const spend of context.spends) {
    oldest = nextEligible[oldest] ?? oldest;
    const wasFullBeforeSpend = oldest > spend.cycleIndex;
    const filled = fillOldestCycles(
      assigned,
      nextEligible,
      oldest,
      spend.cycleIndex,
      spend.amount,
      input.target,
    );
    oldest = filled.oldest;
    if (filled.amount > 0 && wasFullBeforeSpend && input.renewMonths !== null) {
      const index = nextEligible[spend.cycleIndex + 1] ?? spend.cycleIndex + 1;
      const amount = Math.min(
        filled.amount,
        input.target - (assigned.capped.get(index) ?? 0),
      );
      if (amount > 0) {
        add(assigned.capped, index, amount);
        add(assigned.prepaid, index, amount);
        assigned.highestIndex = Math.max(assigned.highestIndex, index);
      }
      filled.amount -= amount;
      filled.lastIndex = index;
    }
    if (filled.amount > 0)
      add(assigned.excess, filled.lastIndex, filled.amount);
  }
  return assigned;
}

/** Xếp chi FIFO, với chi trước chỉ khi mọi kỳ đến ngày chi đã đủ từ trước. */
export function assignGoalSpends(
  input: GoalCycleInput,
  today: string,
): AssignedSpends {
  const currentIndex = currentCycleIndex(
    input.deadline,
    input.renewMonths,
    today,
  );
  const context = prepareGoalCycleSpends(input, today, currentIndex);
  return assignPreparedGoalSpends(input, context, currentIndex);
}
