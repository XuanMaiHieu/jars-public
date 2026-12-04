import { addMonths } from "../../time";
import type { BillRule } from "./types";

const MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;
const LATE_MARK_NEXT_MONTH_LAST_DAY = "07";

/** Kiểm tra khoản cố định có đang hiệu lực trong tháng `month` (`YYYY-MM`) không (PRD-07 §3.1). */
export function isBillActiveInMonth(
  bill: Pick<BillRule, "startMonth" | "endMonth" | "deletedAt">,
  month: string,
): boolean {
  if (bill.deletedAt !== null) return false;
  if (month < bill.startMonth) return false;
  if (bill.endMonth !== null && month > bill.endMonth) return false;
  return true;
}

/** Số ngày trong tháng lịch `month` (`YYYY-MM`), có tính năm nhuận. */
export function daysInCalendarMonth(month: string): number {
  const { year, monthNum } = parseMonth(month);
  if (monthNum === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  if (monthNum === 4 || monthNum === 6 || monthNum === 9 || monthNum === 11) {
    return 30;
  }
  return 31;
}

/**
 * Ngày chi thực tế (`YYYY-MM-DD`) của khoản trong tháng `month`:
 * `dueDay` vượt quá số ngày của tháng (vd 31 trong tháng 2) sẽ lùi về ngày cuối tháng.
 */
export function billDueDate(month: string, dueDay: number): string {
  const maxDay = daysInCalendarMonth(month);
  const clamped = Math.min(maxDay, Math.max(1, Math.trunc(dueDay)));
  return `${month}-${String(clamped).padStart(2, "0")}`;
}

/**
 * Khoảng ngày (`YYYY-MM-DD`, hai đầu đóng) cho ứng viên khớp của tháng `month`:
 * trọn tháng `month` cộng thêm 7 ngày đầu của tháng `month + 1` (PRD-07 §3.5).
 */
export function billCandidateDateRange(month: string): {
  start: string;
  end: string;
} {
  parseMonth(month);
  const nextMonth = addMonths(month, 1);
  return {
    start: `${month}-01`,
    end: `${nextMonth}-${LATE_MARK_NEXT_MONTH_LAST_DAY}`,
  };
}

function parseMonth(month: string): { year: number; monthNum: number } {
  const match = MONTH_REGEX.exec(month);
  if (!match) {
    throw new Error(`Invalid month format (expected YYYY-MM): "${month}"`);
  }
  return {
    year: Number(match[1]),
    monthNum: Number(match[2]),
  };
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}
