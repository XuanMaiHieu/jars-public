import type { GoalCycle } from "./types";

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Cộng tháng từ ngày gốc; không dùng kết quả đã kẹp của lần cộng trước. */
export function addMonthsFromDeadline(
  deadline: string,
  months: number,
): string {
  const year = Number(deadline.slice(0, 4));
  const month = Number(deadline.slice(5, 7));
  const day = Number(deadline.slice(8, 10));
  const rawMonth = month - 1 + months;
  const targetYear = year + Math.floor(rawMonth / 12);
  const targetMonth = (rawMonth % 12) + 1;
  const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return `${targetYear.toString().padStart(4, "0")}-${targetMonth
    .toString()
    .padStart(2, "0")}-${targetDay.toString().padStart(2, "0")}`;
}

function nextDay(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

export function cycleDeadline(
  deadline: string,
  renewMonths: number | null,
  index: number,
): string {
  if (renewMonths === null || index === 0) return deadline;
  return addMonthsFromDeadline(deadline, index * renewMonths);
}

export function cycleAt(
  deadline: string,
  renewMonths: number | null,
  cycleStart: string,
  index: number,
): GoalCycle {
  const previous =
    index === 0 ? null : cycleDeadline(deadline, renewMonths, index - 1);
  return {
    index,
    start: previous === null ? cycleStart : nextDay(previous),
    deadline: cycleDeadline(deadline, renewMonths, index),
  };
}

export function currentCycleIndex(
  deadline: string,
  renewMonths: number | null,
  today: string,
): number {
  if (renewMonths === null || today <= deadline) return 0;
  let index = 0;
  while (cycleDeadline(deadline, renewMonths, index) < today) index += 1;
  return index;
}

export function cycleContainingDate(
  deadline: string,
  renewMonths: number | null,
  cycleStart: string,
  date: string,
): number | null {
  if (date < cycleStart) return null;
  if (renewMonths === null) return 0;
  let index = 0;
  while (cycleDeadline(deadline, renewMonths, index) < date) index += 1;
  return index;
}
