/**
 * Balance chain (PRD-02 §2.1, ADR 17). Pure: no DB, no clock.
 *
 *   Balance(t) = amount of the latest checkpoint c with c.at ≤ t
 *              + Σ income − Σ expense of transactions with c.at < occurred_at ≤ t
 *              (no checkpoint at or before t → null)
 *
 * - A transaction at exactly `c.at` is BEFORE the checkpoint (already in the
 *   counted money).
 * - Checkpoints are totally ordered by (at as an instant, id): two
 *   checkpoints at the same instant are applied in id order, the same on
 *   every device. Every function here takes the list ALREADY SORTED that way
 *   (the service reads it `ORDER BY at, id`; `at` is stored normalised as
 *   `+07:00`, so string order = instant order). Use `sortCheckpoints` for
 *   any other source; an unsorted list throws.
 * - Month M = [start, nextStart) in Vietnam time (`monthRange`):
 *   - opening(M) = balance just BEFORE start (checkpoints and transactions
 *     `< start`) = closing(M − 1); null when no checkpoint is before start;
 *   - closing(M) = balance just before nextStart (23:59:59 of the last day);
 *   - adjustments(M) = Σ adjustment of the checkpoints with
 *     at ∈ [start, nextStart) (the very first checkpoint has no adjustment);
 *   - startCheckpoint = the checkpoint taken exactly at `start` (00:00 of
 *     day 1), for the UI line "Đầu tháng · chốt 01/11" when opening is null.
 *   Invariant (opening ≠ null):
 *     opening + income − expense + adjustments = closing.
 *
 * The SQL side only provides sums (`TxAggregate`); the chain logic is here.
 */
import { compareInstants } from "../sync/instant";
import { monthOf, monthRange } from "../time";

export interface CheckpointPoint {
  id: string;
  /** ISO 8601 instant (stored as `+07:00`). */
  at: string;
  /** Integer VND, may be negative. */
  amount: number;
}

export interface NetRange {
  /** Exclusive lower bound (ISO). null = from the beginning. */
  after: string | null;
  /** Upper bound (ISO). */
  until: string;
  /** true: occurred_at ≤ until; false: occurred_at < until. */
  untilInclusive: boolean;
}

/** Σ income − Σ expense of LIVE transactions in a time range. */
export interface TxAggregate {
  net(range: NetRange): number;
}

function compareCheckpoints(a: CheckpointPoint, b: CheckpointPoint): number {
  return (
    compareInstants(a.at, b.at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** Ascending (at instant, id). Does not mutate the input. */
export function sortCheckpoints<T extends CheckpointPoint>(
  checkpoints: readonly T[],
): T[] {
  return [...checkpoints].sort(compareCheckpoints);
}

function assertSorted(cps: readonly CheckpointPoint[]): void {
  for (let i = 1; i < cps.length; i++) {
    const a = cps[i - 1];
    const b = cps[i];
    if (a !== undefined && b !== undefined && compareCheckpoints(a, b) > 0) {
      throw new Error("checkpoints must be sorted by (at, id)");
    }
  }
}

/** Index of the latest checkpoint with `at ≤ t` (`inclusive`) or `at < t`; -1 = none. */
function indexBefore(
  sorted: readonly CheckpointPoint[],
  t: string,
  inclusive: boolean,
): number {
  let found = -1;
  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i] as CheckpointPoint;
    const cmp = compareInstants(c.at, t);
    if (cmp < 0 || (inclusive && cmp === 0)) found = i;
    else break;
  }
  return found;
}

export interface BalanceResult<T extends CheckpointPoint> {
  balance: number | null;
  /** The checkpoint the balance starts from. */
  checkpoint: T | null;
}

/** PRD-02 §2.1 `Số dư(t)` (at or before t); null before the first checkpoint. */
export function balanceAt<T extends CheckpointPoint>(
  sorted: readonly T[],
  txAgg: TxAggregate,
  t: string,
): BalanceResult<T> {
  assertSorted(sorted);
  const c = sorted[indexBefore(sorted, t, true)];
  if (c === undefined) return { balance: null, checkpoint: null };
  return {
    balance:
      c.amount + txAgg.net({ after: c.at, until: t, untilInclusive: true }),
    checkpoint: c,
  };
}

/** Balance just before instant `t` (checkpoints and transactions `< t`). */
export function balanceBefore(
  sorted: readonly CheckpointPoint[],
  txAgg: TxAggregate,
  t: string,
): number | null {
  assertSorted(sorted);
  const c = sorted[indexBefore(sorted, t, false)];
  if (c === undefined) return null;
  return c.amount + txAgg.net({ after: c.at, until: t, untilInclusive: false });
}

/**
 * `amount − balance just before` of `sorted[i]`. "Just before" = the
 * previous checkpoint in (at, id) order plus transactions in
 * (prev.at, c.at] (a transaction at exactly c.at is inside c). The first
 * checkpoint has no previous balance: null. One aggregate query.
 */
function adjustmentAt(
  sorted: readonly CheckpointPoint[],
  i: number,
  txAgg: TxAggregate,
): number | null {
  const c = sorted[i];
  const prev = sorted[i - 1];
  if (c === undefined || prev === undefined) return null;
  return (
    c.amount -
    (prev.amount +
      txAgg.net({ after: prev.at, until: c.at, untilInclusive: true }))
  );
}

/**
 * Adjustments of the checkpoints with at ∈ [from, to) only (all when no
 * range), by id. Costs one aggregate query per returned checkpoint.
 */
export function checkpointAdjustments(
  sorted: readonly CheckpointPoint[],
  txAgg: TxAggregate,
  range?: { from: string; to: string },
): Map<string, number | null> {
  assertSorted(sorted);
  const out = new Map<string, number | null>();
  sorted.forEach((c, i) => {
    if (
      range !== undefined &&
      (compareInstants(c.at, range.from) < 0 ||
        compareInstants(c.at, range.to) >= 0)
    ) {
      return;
    }
    out.set(c.id, adjustmentAt(sorted, i, txAgg));
  });
  return out;
}

export interface MonthBalances {
  opening: number | null;
  closing: number | null;
  adjustments: number;
  projected: boolean;
  /** Checkpoint taken exactly at 00:00 of day 1 (latest by id), else null. */
  startCheckpoint: { at: string; amount: number } | null;
}

/**
 * Opening / closing / adjustments of `month` ('YYYY-MM'), see the module
 * comment. `now` (ISO) decides `projected` (month after the current
 * Vietnam month).
 */
export function monthBalances(
  sorted: readonly CheckpointPoint[],
  txAgg: TxAggregate,
  month: string,
  now: string,
): MonthBalances {
  const { start, end } = monthRange(month);
  const opening = balanceBefore(sorted, txAgg, start);
  const closing = balanceBefore(sorted, txAgg, end);
  let adjustments = 0;
  for (const a of checkpointAdjustments(sorted, txAgg, {
    from: start,
    to: end,
  }).values()) {
    adjustments += a ?? 0;
  }
  const atStart = sorted[indexBefore(sorted, start, true)];
  const startCheckpoint =
    atStart !== undefined && compareInstants(atStart.at, start) === 0
      ? { at: atStart.at, amount: atStart.amount }
      : null;
  return {
    opening,
    closing,
    adjustments,
    projected: month > monthOf(now),
    startCheckpoint,
  };
}

/**
 * Balance at the END of each day of `days` (ascending `YYYY-MM-DD`, Vietnam
 * time) = `balanceBefore(next day 00:00)`; null before the first checkpoint.
 * `dailyNet` = Σ signed movements (transactions, loans, investments) whose
 * `+07:00` date is that day. While the governing checkpoint does not change,
 * a day is the previous day + its net (no query); a day with a new
 * checkpoint (or the first day) asks `txAgg` once. Same result as calling
 * `balanceBefore` for every day.
 */
export function dailyClosingBalances(
  sorted: readonly CheckpointPoint[],
  txAgg: TxAggregate,
  days: readonly string[],
  dailyNet: ReadonlyMap<string, number>,
): (number | null)[] {
  assertSorted(sorted);
  const out: (number | null)[] = [];
  let prevIdx = -2;
  let prev: number | null = null;
  for (const day of days) {
    const end = `${nextDay(day)}T00:00:00+07:00`;
    const idx = indexBefore(sorted, end, false);
    let value: number | null;
    if (idx === -1) value = null;
    else if (idx === prevIdx && prev !== null) {
      value = prev + (dailyNet.get(day) ?? 0);
    } else {
      const c = sorted[idx] as CheckpointPoint;
      value =
        c.amount +
        txAgg.net({ after: c.at, until: end, untilInclusive: false });
    }
    out.push(value);
    prevIdx = idx;
    prev = value;
  }
  return out;
}

function nextDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** In-memory `TxAggregate` over signed amounts (tests, small lists). */
export function txAggregateFromList(
  txs: readonly { occurredAt: string; net: number }[],
): TxAggregate {
  return {
    net({ after, until, untilInclusive }) {
      let sum = 0;
      for (const t of txs) {
        if (after !== null && compareInstants(t.occurredAt, after) <= 0) {
          continue;
        }
        const c = compareInstants(t.occurredAt, until);
        if (c > 0 || (c === 0 && !untilInclusive)) continue;
        sum += t.net;
      }
      return sum;
    },
  };
}
