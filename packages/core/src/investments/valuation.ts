/**
 * Pure valuation helpers (PRD-06 §3, §6, §8). No DB, no clock.
 *
 * - A position is valued ONLY with the prices of its own shop + product
 *   (the caller passes that list), at the "giá mua vào" (`buy`).
 * - "Price of day D" = the latest row with `date ≤ D` (a day without a
 *   fetch carries the previous one forward). No row yet → valued at cost.
 */
import type { InvestmentAsset } from "@jars/db";
import { addDays } from "../stats/period";
import { parseInstant } from "../sync/instant";
import {
  applyEntry,
  EMPTY_POSITION,
  type PositionEntry,
  type PositionState,
  sortPositionEntries,
  valueAtPrice,
} from "./position";

export interface PricePoint {
  /** `YYYY-MM-DD` Vietnam time. */
  date: string;
  buy: number;
  sell: number;
  fetchedAt: string;
}

/** A price older than this is flagged `stale` (PRD-06 §8 #4). */
export const PRICE_STALE_MS = 24 * 60 * 60 * 1000;

/** Fetched more than 24 h before `now` (unparseable → stale). */
export function isPriceStale(fetchedAt: string, now: string): boolean {
  const f = parseInstant(fetchedAt);
  const n = parseInstant(now);
  if (f === null || n === null) return true;
  return n.epochMs - f.epochMs > PRICE_STALE_MS;
}

/** Ascending by date (then fetchedAt). Does not mutate the input. */
export function sortPricePoints<T extends PricePoint>(
  prices: readonly T[],
): T[] {
  return [...prices].sort((a, b) =>
    a.date !== b.date
      ? a.date < b.date
        ? -1
        : 1
      : a.fetchedAt < b.fetchedAt
        ? -1
        : a.fetchedAt > b.fetchedAt
          ? 1
          : 0,
  );
}

/** Latest price with `date ≤ day` from a list SORTED by date; undefined = none. */
export function priceOnOrBefore<T extends PricePoint>(
  sorted: readonly T[],
  day: string,
): T | undefined {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const p = sorted[mid] as T;
    if (p.date <= day) lo = mid + 1;
    else hi = mid;
  }
  return lo === 0 ? undefined : sorted[lo - 1];
}

/** Value of a position state at a price (or at cost without a price). */
export function positionValue(
  s: PositionState,
  price: PricePoint | undefined,
): number {
  if (s.heldMilli <= 0) return 0;
  return price === undefined ? s.cost : valueAtPrice(s.heldMilli, price.buy);
}

/** "Hôm nay" change from the price: held × (buy of today − buy of yesterday). */
export function todayPriceChange(
  heldMilli: number,
  sortedPrices: readonly PricePoint[],
  today: string,
  asset: InvestmentAsset = "gold",
): number | null {
  if (heldMilli <= 0) return 0;
  const now = priceOnOrBefore(sortedPrices, today);
  const prev = priceOnOrBefore(sortedPrices, addDays(today, -1));
  if (now === undefined || prev === undefined) return null;
  return (
    valueAtPrice(heldMilli, now.buy, asset) -
    valueAtPrice(heldMilli, prev.buy, asset)
  );
}

/** Every day from `from` to `to` inclusive (`YYYY-MM-DD`). */
export function daysBetweenInclusive(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Same day `months` months earlier, clamped to the month's last day. */
export function shiftMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (((total % 12) + 12) % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const nd = Math.min(d, last);
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}

export interface SeriesPosition {
  asset?: InvestmentAsset;
  entries: readonly PositionEntry[];
  /** This position's shop + product prices (any order). */
  prices: readonly PricePoint[];
}

/**
 * Σ position values at the END of each day of `days` (ascending). An
 * entry belongs to the day of its `+07:00` `occurredAt` (first 10 chars).
 */
export function investValueSeries(
  positions: readonly SeriesPosition[],
  days: readonly string[],
): number[] {
  const totals = days.map(() => 0);
  for (const p of positions) {
    const entries = sortPositionEntries(p.entries);
    const prices = sortPricePoints(p.prices);
    let s = EMPTY_POSITION;
    let i = 0;
    days.forEach((day, k) => {
      while (i < entries.length) {
        const e = entries[i] as PositionEntry;
        if (e.occurredAt.slice(0, 10) > day) break;
        s = applyEntry(s, e);
        i++;
      }
      totals[k] =
        (totals[k] as number) +
        (s.heldMilli <= 0
          ? 0
          : priceOnOrBefore(prices, day) === undefined
            ? s.cost
            : valueAtPrice(
                s.heldMilli,
                (priceOnOrBefore(prices, day) as PricePoint).buy,
                p.asset ?? "gold",
              ));
    });
  }
  return totals;
}
