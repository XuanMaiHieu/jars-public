export interface BillMonthCell {
  month: number;
  label: string;
  ym: string;
  selected: boolean;
  disabled: boolean;
}

/** Parse `YYYY-MM` thành `{ year, month }`, trả về `null` nếu không hợp lệ. */
export function parseYearMonth(
  ym: string,
): { year: number; month: number } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym.trim());
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) };
}

/** Hiển thị tháng kết thúc dạng `Tháng 12/2026` hoặc `Lặp mãi`. */
export function formatMonthDisplay(ym: string): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return "Lặp mãi";
  return `Tháng ${String(parsed.month).padStart(2, "0")}/${parsed.year}`;
}

/** Lưới 12 tháng (`T1`..`T12`) của một năm; khoá các tháng trước `minYm`. */
export function buildBillMonthGrid(
  year: number,
  selectedYm: string,
  minYm: string,
): BillMonthCell[] {
  const sel = parseYearMonth(selectedYm);
  return Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const ym = `${year}-${String(month).padStart(2, "0")}`;
    return {
      month,
      label: `T${month}`,
      ym,
      selected: sel?.year === year && sel.month === month,
      disabled: ym < minYm,
    };
  });
}

/** Cho phép lùi năm nếu vẫn còn nằm trong hoặc sau năm của `minYm`. */
export function canPrevBillYear(year: number, minYm: string): boolean {
  const min = parseYearMonth(minYm);
  if (!min) return year > 2000;
  return year > min.year;
}

export interface BillDueDayCell {
  key: string;
  day: number | null;
}

/** Chia 1..31 thành các hàng 7 cột để chọn ngày chi cố định. */
export function buildBillDueDayRows(): BillDueDayCell[][] {
  const rows: BillDueDayCell[][] = [];
  for (let start = 1; start <= 31; start += 7) {
    const row: BillDueDayCell[] = [];
    for (let i = 0; i < 7; i++) {
      const day = start + i;
      row.push(
        day <= 31
          ? { key: `day-${day}`, day }
          : { key: `pad-${start}-${i}`, day: null },
      );
    }
    rows.push(row);
  }
  return rows;
}
