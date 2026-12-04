const VN_OFFSET_MINUTES = 7 * 60;
const VN_OFFSET_MS = VN_OFFSET_MINUTES * 60 * 1000;

const ISO_DATETIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|([+-])(\d{2}):(\d{2}))$/;

const MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;

const LEGACY_DATE_REGEX = /^(\d{2}):(\d{2}) (\d{1,2})\/(\d{1,2})\/(\d{2})$/;

const VN_WEEKDAYS: readonly string[] = [
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
];

export type VnDateStyle = "day-header" | "time" | "short";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function pad4(n: number): string {
  return String(n).padStart(4, "0");
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    case 2:
      return isLeapYear(year) ? 29 : 28;
    default:
      return 0;
  }
}

function isValidCalendarDate(
  year: number,
  month: number,
  day: number,
): boolean {
  if (month < 1 || month > 12) {
    return false;
  }
  const maxDay = daysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

function parseIsoToUtcMs(iso: string): number {
  const match = ISO_DATETIME_REGEX.exec(iso);
  if (!match) {
    throw new Error(`Invalid ISO 8601 datetime string: "${iso}"`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fracRaw = match[7];
  const tzPart = match[8];
  const tzSign = match[9];
  const tzHour = match[10] !== undefined ? Number(match[10]) : 0;
  const tzMinute = match[11] !== undefined ? Number(match[11]) : 0;

  if (!isValidCalendarDate(year, month, day)) {
    throw new Error(`Invalid calendar date in ISO string: "${iso}"`);
  }
  if (hour > 23 || minute > 59 || second > 59) {
    throw new Error(`Invalid time components in ISO string: "${iso}"`);
  }
  if (tzHour > 23 || tzMinute > 59) {
    throw new Error(`Invalid timezone offset in ISO string: "${iso}"`);
  }

  const ms =
    fracRaw !== undefined ? Number(fracRaw.slice(0, 3).padEnd(3, "0")) : 0;

  let offsetMinutes = 0;
  if (tzPart !== "Z") {
    const sign = tzSign === "-" ? -1 : 1;
    offsetMinutes = sign * (tzHour * 60 + tzMinute);
  }

  return (
    Date.UTC(year, month - 1, day, hour, minute, second, ms) -
    offsetMinutes * 60 * 1000
  );
}

interface VnDateParts {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  hour: number;
  minute: number;
  second: number;
}

function toVnDateParts(iso: string): VnDateParts {
  const utcMs = parseIsoToUtcMs(iso);
  const vnShifted = new Date(utcMs + VN_OFFSET_MS);
  return {
    year: vnShifted.getUTCFullYear(),
    month: vnShifted.getUTCMonth() + 1,
    day: vnShifted.getUTCDate(),
    dayOfWeek: vnShifted.getUTCDay(),
    hour: vnShifted.getUTCHours(),
    minute: vnShifted.getUTCMinutes(),
    second: vnShifted.getUTCSeconds(),
  };
}

function parseMonthString(month: string): { year: number; month: number } {
  const match = MONTH_REGEX.exec(month);
  if (!match) {
    throw new Error(`Invalid month format (expected YYYY-MM): "${month}"`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
  };
}

/**
 * Thời điểm hiện tại theo chuẩn ISO 8601 UTC có mili giây.
 */
export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Đổi chuỗi ISO 8601 sang giờ Việt Nam dạng `YYYY-MM-DDTHH:mm:ss+07:00`.
 */
export function toVnIso(utcIso: string): string {
  const p = toVnDateParts(utcIso);
  return `${pad4(p.year)}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}+07:00`;
}

/**
 * Lấy tháng theo giờ Việt Nam dạng `"YYYY-MM"` từ chuỗi ISO 8601 bất kỳ.
 */
export function monthOf(iso: string): string {
  const p = toVnDateParts(iso);
  return `${pad4(p.year)}-${pad2(p.month)}`;
}

/**
 * Cộng/trừ số tháng vào chuỗi `"YYYY-MM"`.
 */
export function addMonths(month: string, delta: number): string {
  if (!Number.isInteger(delta)) {
    throw new Error(`Invalid month delta (expected integer): ${String(delta)}`);
  }
  const parsed = parseMonthString(month);
  const totalMonths = parsed.year * 12 + (parsed.month - 1) + delta;
  const newYear = Math.floor(totalMonths / 12);
  const newMonth = (((totalMonths % 12) + 12) % 12) + 1;
  return `${pad4(newYear)}-${pad2(newMonth)}`;
}

/**
 * Trả về khoảng `[start, end)` của một tháng theo giờ Việt Nam (`+07:00`).
 */
export function monthRange(month: string): { start: string; end: string } {
  parseMonthString(month);
  const nextMonth = addMonths(month, 1);
  return {
    start: `${month}-01T00:00:00+07:00`,
    end: `${nextMonth}-01T00:00:00+07:00`,
  };
}

/**
 * Đổi ngày giờ từ file export cũ `"HH:mm d/M/yy"` (giờ VN) sang ISO `+07:00`.
 */
export function parseLegacyDate(text: string): string {
  const match = LEGACY_DATE_REGEX.exec(text.trim());
  if (!match) {
    throw new Error(
      `Invalid legacy date format (expected "HH:mm d/M/yy"): "${text}"`,
    );
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const day = Number(match[3]);
  const month = Number(match[4]);
  const year = 2000 + Number(match[5]);

  if (hour > 23 || minute > 59) {
    throw new Error(`Invalid time in legacy date: "${text}"`);
  }
  if (!isValidCalendarDate(year, month, day)) {
    throw new Error(`Nonexistent calendar date in legacy date: "${text}"`);
  }

  return `${pad4(year)}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:00+07:00`;
}

/**
 * Định dạng chuỗi ISO sang chuỗi hiển thị theo giờ Việt Nam.
 */
export function formatVnDate(iso: string, style: VnDateStyle): string {
  const p = toVnDateParts(iso);
  switch (style) {
    case "day-header": {
      const weekday = VN_WEEKDAYS[p.dayOfWeek] ?? "";
      return `${weekday}, ${pad2(p.day)}/${pad2(p.month)}`;
    }
    case "time":
      return `${pad2(p.hour)}:${pad2(p.minute)}`;
    case "short":
      return `${pad2(p.day)}/${pad2(p.month)}/${pad4(p.year)}`;
  }
}
