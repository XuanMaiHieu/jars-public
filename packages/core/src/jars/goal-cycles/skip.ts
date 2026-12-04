import { currentCycleIndex } from "./schedule";
import { prepareGoalCycleSpends } from "./spend-context";
import type { GoalCycleInput } from "./types";

/** Skip chỉ sống cùng mốc hiện tại, hạn lịch hiện tại và một kỳ không có chi. */
export function isCycleSkipped(
  input: GoalCycleInput,
  index: number,
  today: string,
): boolean {
  const currentIndex = currentCycleIndex(
    input.deadline,
    input.renewMonths,
    today,
  );
  return prepareGoalCycleSpends(
    input,
    today,
    Math.max(index, currentIndex),
  ).skipped.has(index);
}
