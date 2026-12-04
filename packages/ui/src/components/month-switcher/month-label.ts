const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;

export interface MonthParts {
  year: number;
  /** 1–12 */
  month: number;
}

/** Tách khoá tháng `"YYYY-MM"` (cùng dạng với `monthOf`/`addMonths` của @jars/core). */
export function parseMonthKey(key: string): MonthParts | null {
  const m = MONTH_KEY.exec(key);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) };
}

/** "2026-11" → "2026". Khoá sai → chính khoá đó (không làm sập UI). */
export function monthYearLabel(key: string): string {
  const p = parseMonthKey(key);
  return p ? String(p.year) : key;
}

/** "2026-11" → "Tháng 11". */
export function monthNameLabel(key: string): string {
  const p = parseMonthKey(key);
  return p ? `Tháng ${p.month}` : key;
}

/** "2026-11" → "Tháng 11, 2026" (tiêu đề desktop). */
export function monthFullLabel(key: string): string {
  const p = parseMonthKey(key);
  return p ? `Tháng ${p.month}, ${p.year}` : key;
}
