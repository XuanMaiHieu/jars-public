import type { BudgetPeriod } from "@jars/db";
import type { BudgetPeriodRange } from "../domain/types";
import { addDays, startOfWeek } from "../stats/period";

/** Max periods of a rollover chain (PRD-04 §4.3). Older periods are cut. */
export const MAX_CHAIN_PERIODS: Record<
  Exclude<BudgetPeriod, "custom">,
  number
> = { week: 520, month: 120, year: 50 };

/** The fields of a budget that decide its periods. */
export interface PeriodSpec {
  period: BudgetPeriod;
  startDate: string;
  endDate: string | null;
}

const MS_DAY = 86_400_000;

function utcMs(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

/** ISO-8601 week key `YYYY-Www` (the Thursday decides the year). */
function weekKey(firstDay: string): string {
  const thursday = addDays(firstDay, 3);
  const year = thursday.slice(0, 4);
  const doy = (utcMs(thursday) - utcMs(`${year}-01-01`)) / MS_DAY;
  return `${year}-W${String(Math.floor(doy / 7) + 1).padStart(2, "0")}`;
}

function rangeOf(
  key: string,
  firstDay: string,
  lastDay: string,
): BudgetPeriodRange {
  return {
    key,
    start: `${firstDay}T00:00:00+07:00`,
    end: `${addDays(lastDay, 1)}T00:00:00+07:00`,
    firstDay,
    lastDay,
  };
}

/**
 * The calendar period of `period` containing `day`, ignoring the budget's
 * own start/end (week Monday..Sunday, month, year). Boundaries come from the
 * same helpers as Thống kê (`startOfWeek`/`addDays`), and a test pins them to
 * `resolvePeriod`. We do not call `resolvePeriod` itself here: it also builds
 * bucket key arrays, and a 520-week rollover chain would build 520 of them
 * per budget on every list.
 */
export function calendarPeriod(
  period: Exclude<BudgetPeriod, "custom">,
  day: string,
): BudgetPeriodRange {
  if (period === "week") {
    const from = startOfWeek(day);
    return rangeOf(weekKey(from), from, addDays(from, 6));
  }
  const y = Number(day.slice(0, 4));
  if (period === "year") {
    return rangeOf(
      String(y),
      `${day.slice(0, 4)}-01-01`,
      `${day.slice(0, 4)}-12-31`,
    );
  }
  const m = Number(day.slice(5, 7));
  const ym = day.slice(0, 7);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return rangeOf(ym, `${ym}-01`, `${ym}-${String(lastDay).padStart(2, "0")}`);
}

/** First period of the budget: the one containing `startDate` (custom: the whole range). */
export function firstPeriodOf(b: PeriodSpec): BudgetPeriodRange {
  if (b.period === "custom") {
    return rangeOf("custom", b.startDate, b.endDate ?? b.startDate);
  }
  return calendarPeriod(b.period, b.startDate);
}

/**
 * Last period (the one containing `endDate`), or null when open-ended.
 * Custom: the single period.
 */
export function lastPeriodOf(b: PeriodSpec): BudgetPeriodRange | null {
  if (b.period === "custom") return firstPeriodOf(b);
  return b.endDate === null ? null : calendarPeriod(b.period, b.endDate);
}

/**
 * PRD-04 §4.1: the period containing `anchorDay`, or null when it lies
 * before the first period or after the last one. A period that merely
 * *contains* `startDate` is valid in full (edge case 1: created on 17/11,
 * November counts from 01/11).
 */
export function periodOf(
  b: PeriodSpec,
  anchorDay: string,
): BudgetPeriodRange | null {
  const first = firstPeriodOf(b);
  if (anchorDay < first.firstDay) return null;
  if (b.period === "custom") return anchorDay <= first.lastDay ? first : null;
  const p = calendarPeriod(b.period, anchorDay);
  const last = lastPeriodOf(b);
  if (last !== null && p.firstDay > last.firstDay) return null;
  return p;
}

/** Period right after `p` (custom: none). */
export function nextPeriod(
  b: PeriodSpec,
  p: BudgetPeriodRange,
): BudgetPeriodRange | null {
  if (b.period === "custom") return null;
  return calendarPeriod(b.period, addDays(p.lastDay, 1));
}

/** Period right before `p`, or null when `p` is the first period. */
export function previousPeriod(
  b: PeriodSpec,
  p: BudgetPeriodRange,
): BudgetPeriodRange | null {
  if (b.period === "custom") return null;
  if (p.firstDay <= firstPeriodOf(b).firstDay) return null;
  return calendarPeriod(b.period, addDays(p.firstDay, -1));
}

/**
 * Up to `count` consecutive periods ending with `target`, oldest first,
 * never before the first period and never more than the chain cap
 * (520 weeks / 120 months / 50 years: older periods are cut, so the chain
 * restarts with carry-in 0 at the oldest kept period).
 */
export function periodsEndingAt(
  b: PeriodSpec,
  target: BudgetPeriodRange,
  count: number,
): BudgetPeriodRange[] {
  const cap = b.period === "custom" ? 1 : MAX_CHAIN_PERIODS[b.period];
  const limit = Math.max(1, Math.min(count, cap));
  const out: BudgetPeriodRange[] = [target];
  let cur = target;
  while (out.length < limit) {
    const prev = previousPeriod(b, cur);
    if (prev === null) break;
    out.unshift(prev);
    cur = prev;
  }
  return out;
}
