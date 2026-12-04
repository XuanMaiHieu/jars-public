/**
 * Logic thuần cho ô Ngày / Giờ và cửa sổ nổi (W-01): nhãn ô, lưới lịch tháng,
 * cột cuộn giờ/phút, co cửa sổ cho vừa màn. Dựa trên `datetime-logic` (số học thuần, giờ VN).
 */
import {
  dayOffset,
  daysIn,
  formatVnParts,
  parseVnParts,
} from "./datetime-logic";

/** Vị trí hàng Ngày | Giờ so với gốc form (để cửa sổ nổi bám đúng chỗ). */
export interface FieldAnchor {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Tự bật bàn phím giờ chỉ trên web desktop; native và web nhỏ dùng bánh xe trước. */
export function shouldAutoFocusTimeInput(
  platform: string,
  windowWidth: number,
  desktopBreakpoint: number,
): boolean {
  return platform === "web" && windowWidth >= desktopBreakpoint;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;

/** Tiêu đề cột lịch: tuần bắt đầu thứ Hai. */
export const CALENDAR_WEEKDAYS = [
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
  "CN",
] as const;

/** 0 = Chủ nhật … 6 = thứ Bảy. */
export function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** "Hôm nay, 16/11" / "Hôm qua, 15/11" / "T5, 12/11". */
export function formatDateChip(vnIso: string, nowVnIso: string): string {
  const p = parseVnParts(vnIso);
  const dm = `${pad(p.day)}/${pad(p.month)}`;
  const off = dayOffset(vnIso, nowVnIso);
  if (off === 0) return `Hôm nay, ${dm}`;
  if (off === -1) return `Hôm qua, ${dm}`;
  return `${WEEKDAY_SHORT[weekdayOf(p.year, p.month, p.day)]}, ${dm}`;
}

/** "22:07". */
export function formatTimeChip(vnIso: string): string {
  const p = parseVnParts(vnIso);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Đặt giờ phút, giữ ngày. */
export function withTime(vnIso: string, hour: number, minute: number): string {
  return formatVnParts({ ...parseVnParts(vnIso), hour, minute });
}

/** Đặt năm/tháng/ngày, giữ giờ phút. */
export function withDay(
  vnIso: string,
  year: number,
  month: number,
  day: number,
): string {
  return formatVnParts({ ...parseVnParts(vnIso), year, month, day });
}

export interface MonthView {
  year: number;
  month: number;
}

export function monthViewOf(vnIso: string): MonthView {
  const p = parseVnParts(vnIso);
  return { year: p.year, month: p.month };
}

export function shiftMonthView(view: MonthView, delta: number): MonthView {
  const total = view.year * 12 + (view.month - 1) + delta;
  return {
    year: Math.floor(total / 12),
    month: (((total % 12) + 12) % 12) + 1,
  };
}

/** "Tháng 11, 2026". */
export function monthTitle(view: MonthView): string {
  return `Tháng ${view.month}, ${view.year}`;
}

/** Âm = `a` trước `b`. */
export function compareMonthView(a: MonthView, b: MonthView): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

export interface CalendarCell {
  /** null = ô trống (đệm đầu / cuối tuần). */
  day: number | null;
  today: boolean;
  selected: boolean;
}

/** Lưới lịch tháng, tuần bắt đầu thứ Hai, đệm ô trống cho đủ tuần. */
export function monthGrid(
  view: MonthView,
  selectedVnIso: string,
  nowVnIso: string,
): CalendarCell[] {
  const sel = parseVnParts(selectedVnIso);
  const now = parseVnParts(nowVnIso);
  const lead = (weekdayOf(view.year, view.month, 1) + 6) % 7;
  const total = daysIn(view.year, view.month);
  const blank: CalendarCell = {
    day: null,
    today: false,
    selected: false,
  };
  const cells: CalendarCell[] = [];
  for (let i = 0; i < lead; i++) cells.push(blank);
  const nowKey = now.year * 10000 + now.month * 100 + now.day;
  for (let d = 1; d <= total; d++) {
    const key = view.year * 10000 + view.month * 100 + d;
    cells.push({
      day: d,
      today: key === nowKey,
      selected:
        sel.year === view.year && sel.month === view.month && sel.day === d,
    });
  }
  while (cells.length % 7 !== 0) cells.push(blank);
  return cells;
}

/** Chiều cao một hàng của cột cuộn giờ / phút. */
export const WHEEL_ROW_HEIGHT = 44;

/** Số vòng lặp được render cho cột cuộn vô hạn; vòng giữa là nơi "neo". */
export const WHEEL_LOOPS = 9;
const WHEEL_MID_LOOP = Math.floor(WHEEL_LOOPS / 2);

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** Chỉ số (trong danh sách đã lặp) của hàng nằm giữa khung, từ vị trí cuộn. */
export function wheelIndexFromOffset(
  offsetY: number,
  count: number,
  rowHeight: number = WHEEL_ROW_HEIGHT,
): number {
  const i = Math.round(offsetY / rowHeight);
  return Math.max(0, Math.min(count * WHEEL_LOOPS - 1, i));
}

/** Giá trị 0..count-1 đang nằm giữa khung (vòng quanh). */
export function wheelValueFromOffset(
  offsetY: number,
  count: number,
  rowHeight: number = WHEEL_ROW_HEIGHT,
): number {
  return mod(wheelIndexFromOffset(offsetY, count, rowHeight), count);
}

/** Vị trí cuộn đưa `value` vào giữa khung ở vòng giữa. */
export function wheelCenterOffset(
  value: number,
  count: number,
  rowHeight: number = WHEEL_ROW_HEIGHT,
): number {
  return (WHEEL_MID_LOOP * count + mod(value, count)) * rowHeight;
}

/** Số bước ngắn nhất (có dấu, trong (-count/2, count/2]) để đi từ `from` tới `to`. */
export function wheelShortestDelta(
  from: number,
  to: number,
  count: number,
): number {
  const d = mod(to - from, count);
  return d > count / 2 ? d - count : d;
}

/** Vị trí cuộn tới `to` theo đường ngắn nhất, tính từ vị trí cuộn hiện tại. */
export function wheelTargetOffset(
  currentOffset: number,
  to: number,
  count: number,
  rowHeight: number = WHEEL_ROW_HEIGHT,
): number {
  const idx = wheelIndexFromOffset(currentOffset, count, rowHeight);
  const target = idx + wheelShortestDelta(mod(idx, count), to, count);
  // Kẹp trong danh sách đã render để không cuộn ra ngoài đầu/cuối.
  return Math.max(0, Math.min(count * WHEEL_LOOPS - 1, target)) * rowHeight;
}

/** Kẹp vị trí cuộn trong phạm vi danh sách đã render. */
export function wheelClampOffset(
  offsetY: number,
  count: number,
  rowHeight: number = WHEEL_ROW_HEIGHT,
): number {
  const maxOffset = Math.max(0, (count * WHEEL_LOOPS - 1) * rowHeight);
  return Math.max(0, Math.min(maxOffset, offsetY));
}

/** Chuẩn hoá deltaY của sự kiện `wheel` trên web (`pixel=0`, `line=1`, `page=2`) sang px. */
export function normalizeWheelDeltaPx(
  deltaY: number,
  deltaMode: number,
  rowHeight: number = WHEEL_ROW_HEIGHT,
  viewportHeight: number = rowHeight * 5,
): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 0;
  if (deltaMode === 1) return deltaY * rowHeight;
  if (deltaMode === 2) return deltaY * viewportHeight;
  return deltaY;
}

/**
 * Tính chỉ số hàng cần snap sau khi kết thúc cuộn chuột/trackpad:
 * nếu đã qua nửa hàng thì chọn `endIdx`, còn nếu nhích nhẹ (>= `minStepPx`)
 * trên trackpad/con lăn macOS thì vẫn nhảy đúng 1 bước theo hướng cuộn.
 */
export function wheelSnapIndexFromGesture(
  startOffset: number,
  endOffset: number,
  count: number,
  rowHeight: number = WHEEL_ROW_HEIGHT,
  minStepPx = 4,
): number {
  const startIdx = wheelIndexFromOffset(startOffset, count, rowHeight);
  const endIdx = wheelIndexFromOffset(endOffset, count, rowHeight);
  if (endIdx !== startIdx) return endIdx;
  const delta = endOffset - startOffset;
  if (Math.abs(delta) < minStepPx) return startIdx;
  const step = delta > 0 ? 1 : -1;
  return Math.max(0, Math.min(count * WHEEL_LOOPS - 1, startIdx + step));
}

/**
 * Parse chuỗi giờ người dùng gõ trực tiếp:
 * chấp nhận `"10:44"`, `"1044"`, `"944"`, `"9:5"`, `"9h5"`, `"21h"`.
 * Trả về `null` nếu rỗng hoặc ngoài 00:00–23:59.
 */
export function parseTimeInput(
  raw: string,
): { hour: number; minute: number } | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;

  let hour: number;
  let minute: number;

  const sep = /^(\d{1,2})[:h](\d{0,2})$/.exec(text);
  if (sep) {
    hour = Number(sep[1]);
    minute = sep[2] ? Number(sep[2]) : 0;
  } else if (/^\d{3,4}$/.test(text)) {
    const splitAt = text.length === 3 ? 1 : 2;
    hour = Number(text.slice(0, splitAt));
    minute = Number(text.slice(splitAt));
  } else {
    return null;
  }

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return { hour, minute };
}

/**
 * Chuẩn hoá chuỗi giờ nhập tay dựa trên `vnIso` hiện tại:
 * hợp lệ → trả về `vnIso` mới + chuỗi `HH:MM`; không hợp lệ → giữ nguyên giá trị cũ.
 */
export function commitTimeInput(
  vnIso: string,
  raw: string,
): { vnIso: string; text: string; valid: boolean } {
  const parsed = parseTimeInput(raw);
  if (!parsed) {
    return { vnIso, text: formatTimeChip(vnIso), valid: false };
  }
  const nextIso = withTime(vnIso, parsed.hour, parsed.minute);
  return { vnIso: nextIso, text: formatTimeChip(nextIso), valid: true };
}

/**
 * Khi dừng cuộn: nếu đang ở ngoài vòng giữa thì trả vị trí cùng giá trị ở vòng giữa
 * (nhảy ngầm, không animate); đang ở vòng giữa thì null.
 */
export function wheelRecenterOffset(
  currentOffset: number,
  count: number,
  rowHeight: number = WHEEL_ROW_HEIGHT,
): number | null {
  const idx = wheelIndexFromOffset(currentOffset, count, rowHeight);
  const loop = Math.floor(idx / count);
  if (loop === WHEEL_MID_LOOP) return null;
  return wheelCenterOffset(mod(idx, count), count, rowHeight);
}

/**
 * Chiều cao cố định (px) ngoài lưới ngày của cửa sổ lịch: padding 24, viền 2,
 * 3 khoảng cách 6 giữa 4 khối (18), tiêu đề 40, hàng thứ 15, hàng nút 4 + 44.
 */
export const CALENDAR_CHROME = 24 + 2 + 18 + 40 + 15 + 4 + 44;
/** Chiều cao nút Hôm nay / Hôm qua (vùng chạm 44). */
export const CALENDAR_BUTTON_HEIGHT = 44;
/** Chiều cao cố định ngoài cột cuộn: padding 24 + nhãn 16 + khoảng cách 10. */
const WHEEL_CHROME = 12 * 2 + 2 + 16 + 10;
const POPOVER_GAP = 8;
/** Khoảng cách tối thiểu tới mép trên / dưới màn. */
export const POPOVER_EDGE = 12;
/** Chiều cao ô ngày chuẩn của lịch. */
export const DAY_ROW_HEIGHT = 34;
const MIN_DAY_ROW_HEIGHT = 26;

export interface PopoverFit {
  /** "above": nằm sát trên ô (neo đáy); "pinned": cách mép trên màn `POPOVER_EDGE`, được đè lên ô và bàn phím. */
  placement: "above" | "pinned";
  /** Chiều cao ô ngày (chuẩn 34; chỉ co khi cả màn không đủ chỗ). */
  dayRowHeight: number;
  /** Số hàng nhìn thấy của cột giờ/phút (5, hoặc 3 khi cả màn không đủ chỗ). */
  wheelRows: 3 | 5;
  /** Chiều cao tối đa của cả cửa sổ. */
  maxHeight: number;
  /** Chỉ true khi cả màn không đủ chỗ cho lưới đầy đủ (màn cực thấp): lưới mới cuộn. */
  gridScrolls: boolean;
  /** Chiều cao tối đa của lưới ngày khi `gridScrolls`. */
  gridMaxHeight: number;
}

function placementFor(
  anchorTop: number,
  rootHeight: number,
  needed: number,
): { placement: "above" | "pinned"; maxHeight: number } {
  const room = Math.max(0, anchorTop - POPOVER_GAP - POPOVER_EDGE);
  if (room >= needed) return { placement: "above", maxHeight: room };
  return {
    placement: "pinned",
    maxHeight: Math.max(0, rootHeight - 2 * POPOVER_EDGE),
  };
}

/**
 * Cửa sổ nổi luôn hiện đủ nội dung: mở lên trên ô nếu đủ chỗ; nếu không thì ghim cách mép
 * trên màn 12px và đè lên ô Ngày/Giờ + bàn phím (đang nằm dưới lớp mờ). Chỉ khi cả màn
 * không đủ mới co ô ngày và cho lưới cuộn.
 */
export function fitCalendar(
  anchorTop: number,
  rootHeight: number,
  weeks: number,
): PopoverFit {
  const gaps = (weeks - 1) * 2;
  const needed = CALENDAR_CHROME + weeks * DAY_ROW_HEIGHT + gaps;
  const { placement, maxHeight } = placementFor(anchorTop, rootHeight, needed);
  let dayRowHeight = DAY_ROW_HEIGHT;
  let gridScrolls = false;
  if (needed > maxHeight) {
    dayRowHeight = Math.max(
      MIN_DAY_ROW_HEIGHT,
      Math.floor((maxHeight - CALENDAR_CHROME - gaps) / weeks),
    );
    gridScrolls = CALENDAR_CHROME + weeks * dayRowHeight + gaps > maxHeight;
  }
  return {
    placement,
    dayRowHeight,
    wheelRows: 5,
    maxHeight,
    gridScrolls,
    gridMaxHeight: Math.max(0, maxHeight - CALENDAR_CHROME),
  };
}

/** Cửa sổ giờ: ưu tiên đủ 5 hàng; nếu không đủ chỗ trên ô thì ghim lên trên; 3 hàng chỉ khi cả màn thấp. */
export function fitWheel(anchorTop: number, rootHeight: number): PopoverFit {
  const needed = WHEEL_CHROME + WHEEL_ROW_HEIGHT * 5;
  const { placement, maxHeight } = placementFor(anchorTop, rootHeight, needed);
  return {
    placement,
    dayRowHeight: DAY_ROW_HEIGHT,
    wheelRows: maxHeight >= needed ? 5 : 3,
    maxHeight,
    gridScrolls: false,
    gridMaxHeight: 0,
  };
}

// ---------------------------------------------------------------------------
// Lịch 3 tầng: ngày → tháng → năm
// ---------------------------------------------------------------------------

export type CalendarLevel = "day" | "month" | "year";

export const YEARS_PER_PAGE = 12;
export const MIN_CALENDAR_YEAR = 2000;
/** Giới hạn trên khi đi tới tương lai (khớp MAX_YEAR của datetime-logic). */
export const MAX_CALENDAR_YEAR = 2100;

export interface CalendarNav {
  level: CalendarLevel;
  year: number;
  month: number;
  /** Năm đầu của trang lưới năm. */
  yearStart: number;
}

/** Trang năm mở lần đầu: năm đang xem nằm ở ô thứ 10 (2017–2028 khi xem 2026). */
export function yearPageStart(year: number): number {
  return year - 9;
}

export function initialCalendarNav(view: MonthView): CalendarNav {
  return {
    level: "day",
    year: view.year,
    month: view.month,
    yearStart: yearPageStart(view.year),
  };
}

export type CalendarAction =
  | { type: "title" }
  | { type: "prev" }
  | { type: "next" }
  | { type: "pickMonth"; month: number }
  | { type: "pickYear"; year: number };

/** Chuyển tầng / đổi trang. Chọn năm → lưới tháng; chọn tháng → lưới ngày (không đổi ngày đã chọn). */
export function calendarReduce(
  nav: CalendarNav,
  action: CalendarAction,
): CalendarNav {
  switch (action.type) {
    case "title":
      if (nav.level === "day") return { ...nav, level: "month" };
      if (nav.level === "month") {
        return { ...nav, level: "year", yearStart: yearPageStart(nav.year) };
      }
      return nav;
    case "prev":
    case "next": {
      const dir = action.type === "next" ? 1 : -1;
      if (nav.level === "day") {
        const v = shiftMonthView({ year: nav.year, month: nav.month }, dir);
        return { ...nav, year: v.year, month: v.month };
      }
      if (nav.level === "month") return { ...nav, year: nav.year + dir };
      return {
        ...nav,
        yearStart: Math.max(
          MIN_CALENDAR_YEAR,
          nav.yearStart + dir * YEARS_PER_PAGE,
        ),
      };
    }
    case "pickMonth":
      return { ...nav, level: "day", month: action.month };
    case "pickYear":
      return {
        ...nav,
        level: "month",
        year: action.year,
        yearStart: yearPageStart(action.year),
      };
  }
}

/** Có đi tiếp (tới năm 2100) / lùi (tới năm 2000) được không. Ngày giờ tương lai chọn được. */
export function calendarCanStep(nav: CalendarNav, dir: -1 | 1): boolean {
  if (nav.level === "day") {
    const v = { year: nav.year, month: nav.month };
    return dir === 1
      ? compareMonthView(v, { year: MAX_CALENDAR_YEAR, month: 12 }) < 0
      : compareMonthView(v, { year: MIN_CALENDAR_YEAR, month: 1 }) > 0;
  }
  if (nav.level === "month") {
    return dir === 1
      ? nav.year < MAX_CALENDAR_YEAR
      : nav.year > MIN_CALENDAR_YEAR;
  }
  return dir === 1
    ? nav.yearStart + YEARS_PER_PAGE <= MAX_CALENDAR_YEAR
    : nav.yearStart > MIN_CALENDAR_YEAR;
}

/** Tiêu đề: "Tháng 11, 2026" / "2026" / "2017–2028". */
export function calendarTitle(nav: CalendarNav): string {
  if (nav.level === "day") return monthTitle(nav);
  if (nav.level === "month") return String(nav.year);
  return `${nav.yearStart}\u2013${nav.yearStart + YEARS_PER_PAGE - 1}`;
}

/** Tiêu đề bấm được (có mũi tên ▾) trừ tầng năm. */
export function calendarTitleIsButton(nav: CalendarNav): boolean {
  return nav.level !== "year";
}

export interface PickCell {
  value: number;
  /** "T1".."T12" hoặc "2026". */
  label: string;
  today: boolean;
  selected: boolean;
  /** Ngoài khoảng cho phép (năm < 2000 hoặc > 2100): mờ và không chọn được. */
  disabled: boolean;
}

/** 12 ô tháng của năm `year`. */
export function monthPickGrid(
  year: number,
  selectedVnIso: string,
  nowVnIso: string,
): PickCell[] {
  const sel = parseVnParts(selectedVnIso);
  const now = parseVnParts(nowVnIso);
  const nowKey = now.year * 12 + now.month;
  return Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const key = year * 12 + m;
    return {
      value: m,
      label: `T${m}`,
      today: key === nowKey,
      selected: sel.year === year && sel.month === m,
      disabled: false,
    };
  });
}

/** 12 năm từ `yearStart`. */
export function yearPickGrid(
  yearStart: number,
  selectedVnIso: string,
  nowVnIso: string,
): PickCell[] {
  const sel = parseVnParts(selectedVnIso);
  const now = parseVnParts(nowVnIso);
  return Array.from({ length: YEARS_PER_PAGE }, (_, i) => {
    const y = yearStart + i;
    return {
      value: y,
      label: String(y),
      today: y === now.year,
      selected: y === sel.year,
      disabled: y < MIN_CALENDAR_YEAR || y > MAX_CALENDAR_YEAR,
    };
  });
}
