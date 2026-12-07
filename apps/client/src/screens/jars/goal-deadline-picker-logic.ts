import {
  type CalendarCell,
  type CalendarNav,
  monthGrid,
} from "../transaction-form/calendar-logic";
import { parseDmy } from "./jar-shared";

export interface GoalDayCell extends CalendarCell {
  key: string;
}

/** Trả về `YYYY-MM-DD` hợp lệ từ chuỗi `dd/mm/yyyy`, hoặc fallback về `todayYmd`. */
export function parseGoalDateOrToday(
  deadlineDmy: string,
  todayYmd: string,
): string {
  return parseDmy(deadlineDmy) ?? todayYmd;
}

/** Chuyển `YYYY-MM-DD` sang ISO giữa ngày giờ VN để dùng chung helper lịch. */
export function toVnIsoMidday(ymd: string): string {
  return `${ymd}T12:00:00+07:00`;
}

/** Định dạng `year/month/day` thành `dd/mm/yyyy`. */
export function formatPickedYmdToDmy(
  year: number,
  month: number,
  day: number,
): string {
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

/** Chia lưới ngày của một tháng thành các hàng 7 cột (T2–CN). */
export function buildGoalDayGrid(
  nav: CalendarNav,
  selectedYmd: string,
  todayYmd: string,
): GoalDayCell[][] {
  const cells = monthGrid(
    { year: nav.year, month: nav.month },
    toVnIsoMidday(selectedYmd),
    toVnIsoMidday(todayYmd),
  );
  const rows: GoalDayCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    const slice = cells.slice(i, i + 7);
    rows.push(
      slice.map((cell, offset) => ({
        ...cell,
        key:
          cell.day !== null
            ? `d-${cell.day}`
            : `pad-${Math.floor(i / 7)}-${offset}`,
      })),
    );
  }
  return rows;
}
