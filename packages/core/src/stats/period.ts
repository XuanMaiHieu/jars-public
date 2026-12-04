import type { StatsPeriod } from "./types";

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_DAY = 86_400_000;

const pad2 = (n: number) => String(n).padStart(2, "0");

function parseDate(date: string): { y: number; m: number; d: number } {
  const match = DATE_REGEX.exec(date);
  if (!match) throw new Error(`Invalid date (expected YYYY-MM-DD): "${date}"`);
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const back = new Date(Date.UTC(y, m - 1, d));
  if (
    back.getUTCFullYear() !== y ||
    back.getUTCMonth() !== m - 1 ||
    back.getUTCDate() !== d
  ) {
    throw new Error(`Nonexistent calendar date: "${date}"`);
  }
  return { y, m, d };
}

function fmt(ms: number): string {
  const t = new Date(ms);
  return `${String(t.getUTCFullYear()).padStart(4, "0")}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
}

/** Cộng `delta` ngày vào `YYYY-MM-DD`. */
export function addDays(date: string, delta: number): string {
  const { y, m, d } = parseDate(date);
  return fmt(Date.UTC(y, m - 1, d) + delta * MS_DAY);
}

/** Thứ Hai của tuần chứa `date`. */
export function startOfWeek(date: string): string {
  const { y, m, d } = parseDate(date);
  const ms = Date.UTC(y, m - 1, d);
  const dow = new Date(ms).getUTCDay(); // 0 = CN
  return fmt(ms - ((dow + 6) % 7) * MS_DAY);
}

function daysOfMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export interface StatsPeriodInfo {
  from: string;
  to: string;
  keys: string[];
  prevFrom: string;
  prevTo: string;
  prevKeys: string[];
  /** Chỉ số bucket của `today` trong kỳ, hoặc `null`. */
  todayIndex: number | null;
  /** Số bucket đã trôi qua (gồm hôm nay): 0 nếu kỳ chưa bắt đầu. */
  elapsed: number;
}

function dayKeys(from: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(from, i));
}

function monthKeys(y: number): string[] {
  return Array.from({ length: 12 }, (_, i) => `${y}-${pad2(i + 1)}`);
}

/**
 * Kỳ chứa `anchor` + kỳ liền trước. Thuần: `today` truyền vào (giờ VN).
 * Tuần bắt đầu thứ Hai; tháng chia theo ngày; năm chia theo tháng.
 * Ném `Error` khi `anchor`/`today` không phải ngày hợp lệ.
 */
export function resolvePeriod(
  period: StatsPeriod,
  anchor: string,
  today: string,
): StatsPeriodInfo {
  const a = parseDate(anchor);
  parseDate(today);
  let keys: string[];
  let prevKeys: string[];
  let from: string;
  let to: string;
  let prevFrom: string;
  let prevTo: string;
  let todayKey: string;

  if (period === "week") {
    from = startOfWeek(anchor);
    to = addDays(from, 6);
    prevFrom = addDays(from, -7);
    prevTo = addDays(from, -1);
    keys = dayKeys(from, 7);
    prevKeys = dayKeys(prevFrom, 7);
    todayKey = today;
  } else if (period === "month") {
    from = `${a.y}-${pad2(a.m)}-01`;
    to = `${a.y}-${pad2(a.m)}-${pad2(daysOfMonth(a.y, a.m))}`;
    prevTo = addDays(from, -1);
    const p = parseDate(prevTo);
    prevFrom = `${String(p.y).padStart(4, "0")}-${pad2(p.m)}-01`;
    keys = dayKeys(from, daysOfMonth(a.y, a.m));
    prevKeys = dayKeys(prevFrom, daysOfMonth(p.y, p.m));
    todayKey = today;
  } else {
    from = `${a.y}-01-01`;
    to = `${a.y}-12-31`;
    prevFrom = `${a.y - 1}-01-01`;
    prevTo = `${a.y - 1}-12-31`;
    keys = monthKeys(a.y);
    prevKeys = monthKeys(a.y - 1);
    todayKey = today.slice(0, 7);
  }

  const idx = keys.indexOf(todayKey);
  const todayIndex = idx >= 0 ? idx : null;
  const first = keys[0] ?? "";
  const elapsed =
    todayIndex !== null ? todayIndex + 1 : todayKey < first ? 0 : keys.length;
  return { from, to, keys, prevFrom, prevTo, prevKeys, todayIndex, elapsed };
}
