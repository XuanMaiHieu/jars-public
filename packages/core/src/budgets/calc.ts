import type {
  Budget,
  BudgetHistoryItem,
  BudgetPeriodRange,
  BudgetStatus,
  BudgetView,
} from "../domain/types";
import { addDays } from "../stats/period";
import {
  firstPeriodOf,
  lastPeriodOf,
  MAX_CHAIN_PERIODS,
  type PeriodSpec,
  periodOf,
  periodsEndingAt,
} from "./period";

/** Expense of one category on one Vietnam day (the single SQL aggregate). */
export interface SpendRow {
  categoryId: string;
  /** `YYYY-MM-DD`. */
  day: string;
  amount: number;
}

export interface AmountRow {
  effectiveFrom: string;
  amount: number;
}

type ScopeSpec = Pick<Budget, "scope" | "categoryIds">;

const MS_DAY = 86_400_000;
/** Below this share of the period elapsed, `projected` is too noisy (PRD-04 §4.4). */
export const MIN_ELAPSED_FOR_PROJECTION = 0.2;

/** Predicate "does the budget count this expense category" (PRD-04 §4.2). */
export function scopeMatcher(b: ScopeSpec): (categoryId: string) => boolean {
  if (b.scope === "all") return () => true;
  const ids = new Set(b.categoryIds);
  return b.scope === "include" ? (id) => ids.has(id) : (id) => !ids.has(id);
}

/**
 * Sum of `rows` per period. `periods` must be consecutive and ascending and
 * `rows` sorted by day ascending; rows outside every period are ignored.
 */
export function spentPerPeriod(
  periods: BudgetPeriodRange[],
  rows: SpendRow[],
  counts: (categoryId: string) => boolean,
): number[] {
  const out = periods.map(() => 0);
  let i = 0;
  for (const r of rows) {
    if (!counts(r.categoryId)) continue;
    while (i < periods.length && (periods[i]?.lastDay ?? "") < r.day) i++;
    if (i >= periods.length) break;
    if (r.day >= (periods[i]?.firstDay ?? "")) {
      out[i] = (out[i] ?? 0) + r.amount;
    }
  }
  return out;
}

/** Limit effective at `firstDay`: the live row with the greatest `effectiveFrom <= firstDay`. */
export function baseAt(amounts: AmountRow[], firstDay: string): number | null {
  let best: AmountRow | null = null;
  for (const a of amounts) {
    if (a.effectiveFrom <= firstDay) {
      if (best === null || a.effectiveFrom > best.effectiveFrom) best = a;
    }
  }
  return best === null ? null : best.amount;
}

export interface ChainItem {
  period: BudgetPeriodRange;
  base: number | null;
  carryIn: number;
  available: number | null;
  spent: number;
}

/**
 * PRD-04 §4.3. `periods` ascending and consecutive; the first one starts the
 * chain (carry-in 0). A period without a limit breaks the chain: the next
 * carry-in is 0. `none` never carries.
 */
export function computeChain(
  periods: BudgetPeriodRange[],
  spent: number[],
  amounts: AmountRow[],
  rollover: Budget["rollover"],
): ChainItem[] {
  const out: ChainItem[] = [];
  for (const [i, period] of periods.entries()) {
    const base = baseAt(amounts, period.firstDay);
    const prev = out[i - 1];
    let carryIn = 0;
    if (rollover !== "none" && prev !== undefined && prev.available !== null) {
      const left = prev.available - prev.spent;
      carryIn = rollover === "surplus" ? Math.max(0, left) : left;
    }
    out.push({
      period,
      base,
      carryIn,
      available: base === null ? null : base + carryIn,
      spent: spent[i] ?? 0,
    });
  }
  return out;
}

/**
 * Status of a period given its numbers (PRD-04 §4.4). Integer compares only
 * (`spent × 100 >= alertPct × available`) so no float edge at exactly 80 %.
 * `available <= 0` (possible with rollover `both`): nothing left to spend,
 * `over` when remaining is negative (any spend counts), else `warn`.
 */
export function statusOf(
  spent: number,
  available: number,
  alertPct: number,
  projected: number | null,
): BudgetStatus {
  if (available <= 0) return spent - available > 0 ? "over" : "warn";
  if (spent > available) return "over";
  if (spent * 100 >= alertPct * available) return "warn";
  if (projected !== null && projected > available) return "watch";
  return "ok";
}

/** Input of `crossedThresholds`: the part of a `BudgetView` it needs. */
export type ThresholdState = Pick<
  BudgetView,
  "spent" | "available" | "alertPct"
>;

/**
 * Toast after saving a transaction (PRD-04 §5.5): did it push the budget
 * across 100 % (`over`, wins) or across `alertPct` (`warn`)? Only a
 * *crossing* counts (before below, after at/above), so a budget already over
 * stays silent. `alertPct` and `available` come from `after`.
 */
export function crossedThresholds(
  before: ThresholdState,
  after: ThresholdState,
): "over" | "warn" | null {
  const avail = after.available;
  if (avail === null || avail <= 0) return null;
  const wasOver = before.spent > avail;
  const isOver = after.spent > avail;
  if (isOver && !wasOver) return "over";
  if (isOver) return null;
  const at = (spent: number) => spent * 100 >= after.alertPct * avail;
  return at(after.spent) && !at(before.spent) ? "warn" : null;
}

export interface EvalContext {
  /** Today in Vietnam, `YYYY-MM-DD`. */
  today: string;
  /** Epoch ms of "now". */
  nowMs: number;
  /** Day the view is evaluated at (default `today`). */
  anchor: string;
}

export interface Evaluation {
  view: BudgetView;
  /** Chain periods ending with the target, oldest first. */
  chain: ChainItem[];
  /** The period the view describes; null when inactive. */
  target: BudgetPeriodRange | null;
}

/**
 * Target period of a view: the anchor's period; after the budget ended, its
 * final period (so the card can show the closing result, edge case 12);
 * null before it starts.
 */
export function targetPeriod(
  b: PeriodSpec,
  anchor: string,
): { period: BudgetPeriodRange | null; ended: boolean } {
  const p = periodOf(b, anchor);
  if (p !== null) return { period: p, ended: false };
  if (anchor < firstPeriodOf(b).firstDay) return { period: null, ended: false };
  return { period: lastPeriodOf(b), ended: true };
}

/** How many periods back the chain must reach for a given budget. */
export function chainSpan(b: Budget, minimum: number): number {
  if (b.rollover === "none" || b.period === "custom") return minimum;
  return MAX_CHAIN_PERIODS[b.period];
}

/** Whole days from `from` to `to` (both `YYYY-MM-DD`). */
function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_DAY,
  );
}

/**
 * Pure evaluation of a budget at `ctx.anchor` (PRD-04 §4).
 *
 * Rounding (all money stays integer VND):
 * - `expected = Math.round(available × elapsed)` (half up);
 * - `projected = Math.round(spent / elapsed)` (half up), only when
 *   `elapsed >= 0.2`;
 * - `perDay = Math.floor(max(0, remaining) / daysLeft)` (down: never promise
 *   more than what is left);
 * - `pct` and `pace` are plain ratios, not rounded.
 * `elapsed = (now − start) / (end − start)` is continuous (not by whole days)
 * and clamped to [0, 1]. `expected`, `pace`, `perDay`, `projected`,
 * `daysLeft` exist only while `today` is inside the period; viewing a past or
 * future period leaves them null and the status uses `pct` only.
 *
 * `rows` must be sorted by day and cover every chain period.
 */
export function evaluateBudget(
  b: Budget,
  amounts: AmountRow[],
  rows: SpendRow[],
  ctx: EvalContext,
  span: number,
): Evaluation {
  const { period: target, ended } = targetPeriod(b, ctx.anchor);
  if (target === null) {
    return { view: inactiveView(b, null), chain: [], target: null };
  }
  const periods = periodsEndingAt(b, target, span);
  const spent = spentPerPeriod(periods, rows, scopeMatcher(b));
  const chain = computeChain(periods, spent, amounts, b.rollover);
  const cur = chain[chain.length - 1];
  if (cur === undefined) {
    return { view: inactiveView(b, target), chain, target };
  }

  const { base, carryIn, available } = cur;
  const remaining = available === null ? null : available - cur.spent;
  const pct =
    available !== null && available > 0 ? (cur.spent / available) * 100 : null;

  const live =
    !ended && ctx.today >= target.firstDay && ctx.today <= target.lastDay;
  let elapsed = 0;
  if (live) {
    const s = Date.parse(target.start);
    const e = Date.parse(target.end);
    elapsed = Math.min(1, Math.max(0, (ctx.nowMs - s) / (e - s)));
  }
  const daysLeft = live ? daysBetween(ctx.today, target.lastDay) + 1 : null;
  const expected =
    live && available !== null && available > 0
      ? Math.round(available * elapsed)
      : null;
  const pace = expected !== null && expected > 0 ? cur.spent / expected : null;
  const perDay =
    live && remaining !== null && daysLeft !== null
      ? Math.floor(Math.max(0, remaining) / daysLeft)
      : null;
  const projected =
    live && elapsed >= MIN_ELAPSED_FOR_PROJECTION
      ? Math.round(cur.spent / elapsed)
      : null;

  let status: BudgetStatus;
  if (available === null) status = "inactive";
  else if (ended) status = "ended";
  else status = statusOf(cur.spent, available, b.alertPct, projected);

  const view: BudgetView = {
    ...b,
    current: target,
    base,
    carryIn,
    available,
    spent: cur.spent,
    remaining,
    pct,
    expected,
    pace,
    perDay,
    projected,
    daysLeft,
    status,
  };
  return { view, chain, target };
}

function inactiveView(
  b: Budget,
  current: BudgetPeriodRange | null,
): BudgetView {
  return {
    ...b,
    current,
    base: null,
    carryIn: 0,
    available: null,
    spent: 0,
    remaining: null,
    pct: null,
    expected: null,
    pace: null,
    perDay: null,
    projected: null,
    daysLeft: null,
    status: "inactive",
  };
}

/** Last `n` chain periods as history items, oldest first. */
export function historyOf(chain: ChainItem[], n: number): BudgetHistoryItem[] {
  return chain.slice(-n).map((c) => ({
    period: c.period,
    available: c.available,
    spent: c.spent,
  }));
}

/** Every day of `period` with its spend and running total (days after `today`: null). */
export function dailySeries(
  period: BudgetPeriodRange,
  rows: SpendRow[],
  counts: (categoryId: string) => boolean,
  today: string,
): { date: string; spent: number; cumulative: number | null }[] {
  const perDay = new Map<string, number>();
  for (const r of rows) {
    if (r.day < period.firstDay || r.day > period.lastDay) continue;
    if (!counts(r.categoryId)) continue;
    perDay.set(r.day, (perDay.get(r.day) ?? 0) + r.amount);
  }
  const out: { date: string; spent: number; cumulative: number | null }[] = [];
  let run = 0;
  for (let d = period.firstDay; d <= period.lastDay; d = addDays(d, 1)) {
    const spent = perDay.get(d) ?? 0;
    run += spent;
    out.push({ date: d, spent, cumulative: d > today ? null : run });
  }
  return out;
}

/**
 * Median of `values`, even count = mean of the two middle values (may be
 * fractional); null when empty.
 */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((x, y) => x - y);
  const mid = Math.floor(s.length / 2);
  const hi = s[mid] ?? 0;
  return s.length % 2 === 1 ? hi : ((s[mid - 1] ?? 0) + hi) / 2;
}

/** Round up to a multiple of 50.000 VND (PRD-04 §4.5). */
export function roundUpTo50k(n: number): number {
  return Math.ceil(n / 50_000) * 50_000;
}
