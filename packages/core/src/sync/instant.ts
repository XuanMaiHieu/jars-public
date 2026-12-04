/**
 * Instant comparison for ISO 8601 timestamps (sync-protocol §3, LWW).
 *
 * `updated_at` strings may carry different offsets (`Z`, `+07:00`) or
 * precisions, so lexical comparison is wrong: `2026-11-14T08:00:00+07:00`
 * and `2026-11-14T01:00:00.000Z` are the same instant. We parse to
 * (epoch ms, sub-millisecond nanos) and compare numerically.
 */

const ISO_INSTANT_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|([+-])(\d{2})(?::?(\d{2}))?)$/;

export interface Instant {
  /** Milliseconds since epoch (integer). */
  epochMs: number;
  /** Fraction below one millisecond, in nanoseconds (0..999_999). */
  subMsNanos: number;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Strict parse; `null` when not a valid ISO 8601 date-time with offset. */
export function parseInstant(iso: string): Instant | null {
  const m = ISO_INSTANT_REGEX.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] === undefined ? 0 : Number(m[6]);
  const frac = (m[7] ?? "").padEnd(9, "0");
  const tzHour = m[10] === undefined ? 0 : Number(m[10]);
  const tzMinute = m[11] === undefined ? 0 : Number(m[11]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  if (tzHour > 23 || tzMinute > 59) return null;
  const sign = m[9] === "-" ? -1 : 1;
  const offsetMin = m[8] === "Z" ? 0 : sign * (tzHour * 60 + tzMinute);
  const ms = Number(frac.slice(0, 3));
  const epochMs =
    Date.UTC(year, month - 1, day, hour, minute, second, ms) -
    offsetMin * 60_000;
  return { epochMs, subMsNanos: Number(frac.slice(3)) };
}

export function isValidInstant(iso: string): boolean {
  return parseInstant(iso) !== null;
}

function mustParse(iso: string): Instant {
  const p = parseInstant(iso);
  if (p === null) throw new Error(`Invalid ISO 8601 instant: "${iso}"`);
  return p;
}

/** -1 / 0 / 1 as instants. Throws on an unparseable string. */
export function compareInstants(a: string, b: string): -1 | 0 | 1 {
  const pa = mustParse(a);
  const pb = mustParse(b);
  if (pa.epochMs !== pb.epochMs) return pa.epochMs < pb.epochMs ? -1 : 1;
  if (pa.subMsNanos !== pb.subMsNanos) {
    return pa.subMsNanos < pb.subMsNanos ? -1 : 1;
  }
  return 0;
}

/** Equality for nullable timestamp fields (null only equals null). */
export function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return compareInstants(a, b) === 0;
}

/**
 * A timestamp for a write that must win LWW over `previous`: `now`, or
 * 1 ms after the latest previous value if the clock is behind (skew guard).
 * Returned as ISO UTC with ms (`toISOString` formatting only, no clock read).
 */
export function bumpedTimestamp(
  now: string,
  previous: readonly string[],
): string {
  let ms = mustParse(now).epochMs;
  for (const p of previous) {
    const prev = mustParse(p).epochMs + 1;
    if (prev > ms) ms = prev;
  }
  return new Date(ms).toISOString();
}
