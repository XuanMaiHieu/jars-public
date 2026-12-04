import { describe, expect, it } from "vitest";
import {
  calendarCanStep,
  calendarReduce,
  calendarTitle,
  calendarTitleIsButton,
  commitTimeInput,
  compareMonthView,
  formatDateChip,
  formatTimeChip,
  initialCalendarNav,
  monthGrid,
  monthPickGrid,
  monthTitle,
  monthViewOf,
  normalizeWheelDeltaPx,
  parseTimeInput,
  shiftMonthView,
  shouldAutoFocusTimeInput,
  WHEEL_LOOPS,
  WHEEL_ROW_HEIGHT,
  weekdayOf,
  wheelCenterOffset,
  wheelClampOffset,
  wheelIndexFromOffset,
  wheelRecenterOffset,
  wheelShortestDelta,
  wheelSnapIndexFromGesture,
  wheelTargetOffset,
  wheelValueFromOffset,
  withDay,
  withTime,
  yearPageStart,
  yearPickGrid,
} from "./calendar-logic";

const NOW = "2026-11-16T08:56:00+07:00";

describe("formatDateChip / formatTimeChip", () => {
  it("hôm nay, hôm qua, thứ", () => {
    expect(formatDateChip("2026-11-16T22:07:00+07:00", NOW)).toBe(
      "Hôm nay, 16/11",
    );
    expect(formatDateChip("2026-11-15T22:07:00+07:00", NOW)).toBe(
      "Hôm qua, 15/11",
    );
    expect(formatDateChip("2026-11-12T22:07:00+07:00", NOW)).toBe("T5, 12/11");
    expect(formatDateChip("2026-11-08T22:07:00+07:00", NOW)).toBe("CN, 08/11");
  });
  it("giờ phút có số 0 đệm", () => {
    expect(formatTimeChip("2026-11-16T07:05:00+07:00")).toBe("07:05");
  });
});

describe("shouldAutoFocusTimeInput", () => {
  it("chỉ tự focus trên web khi đạt breakpoint desktop", () => {
    expect(shouldAutoFocusTimeInput("web", 1200, 1024)).toBe(true);
    expect(shouldAutoFocusTimeInput("web", 700, 1024)).toBe(false);
    expect(shouldAutoFocusTimeInput("android", 1200, 1024)).toBe(false);
  });
});

describe("withTime / withDay", () => {
  it("đặt giờ giữ ngày và ngược lại", () => {
    expect(withTime("2026-11-12T22:07:00+07:00", 8, 5)).toBe(
      "2026-11-12T08:05:00+07:00",
    );
    expect(withDay("2026-11-12T22:07:00+07:00", 2026, 10, 30)).toBe(
      "2026-10-30T22:07:00+07:00",
    );
  });
});

describe("weekdayOf", () => {
  it("16/11/2026 là thứ Hai, 1/11/2026 là Chủ nhật", () => {
    expect(weekdayOf(2026, 11, 16)).toBe(1);
    expect(weekdayOf(2026, 11, 1)).toBe(0);
  });
});

describe("tháng hiển thị", () => {
  it("chuyển tháng qua ranh giới năm", () => {
    expect(shiftMonthView({ year: 2026, month: 12 }, 1)).toEqual({
      year: 2027,
      month: 1,
    });
    expect(shiftMonthView({ year: 2026, month: 1 }, -1)).toEqual({
      year: 2025,
      month: 12,
    });
    expect(monthTitle({ year: 2026, month: 11 })).toBe("Tháng 11, 2026");
    expect(monthViewOf("2026-11-16T08:56:00+07:00")).toEqual({
      year: 2026,
      month: 11,
    });
  });
  it("so sánh tháng", () => {
    expect(
      compareMonthView({ year: 2026, month: 10 }, { year: 2026, month: 11 }),
    ).toBeLessThan(0);
    expect(
      compareMonthView({ year: 2026, month: 11 }, { year: 2026, month: 11 }),
    ).toBe(0);
  });
});

describe("monthGrid", () => {
  const view = { year: 2026, month: 11 };
  const grid = monthGrid(view, "2026-11-12T10:00:00+07:00", NOW);
  it("tuần bắt đầu thứ Hai: 1/11 (CN) nằm ở cột cuối của hàng đầu", () => {
    expect(grid.slice(0, 6).every((c) => c.day === null)).toBe(true);
    expect(grid[6]?.day).toBe(1);
    expect(grid.length % 7).toBe(0);
    expect(grid.length).toBe(42);
  });
  it("đủ 30 ngày", () => {
    expect(grid.filter((c) => c.day !== null)).toHaveLength(30);
  });
  it("hôm nay, ngày chọn và ngày tương lai", () => {
    const by = (d: number) => grid.find((c) => c.day === d);
    expect(by(16)).toMatchObject({ today: true });
    expect(by(12)).toMatchObject({ selected: true, today: false });
    expect(by(17)?.today).toBe(false);
  });
  it("tháng khác không có ngày hôm nay hay ngày chọn", () => {
    const next = monthGrid({ year: 2026, month: 12 }, NOW, NOW);
    expect(next.some((c) => c.today || c.selected)).toBe(false);
    const prev = monthGrid({ year: 2026, month: 10 }, NOW, NOW);
    expect(prev.some((c) => c.today || c.selected)).toBe(false);
  });
  it("tháng 2 năm nhuận có 29 ngày", () => {
    const g = monthGrid({ year: 2028, month: 2 }, NOW, NOW);
    expect(g.filter((c) => c.day !== null)).toHaveLength(29);
  });
});

describe("cột cuộn vô hạn giờ / phút", () => {
  const R = WHEEL_ROW_HEIGHT;
  it("chỉ số từ scrollTop, làm tròn và kẹp trong toàn bộ danh sách lặp", () => {
    expect(wheelIndexFromOffset(0, 24)).toBe(0);
    expect(wheelIndexFromOffset(R, 24)).toBe(1);
    expect(wheelIndexFromOffset(R - 1, 24)).toBe(1);
    expect(wheelIndexFromOffset(21, 24)).toBe(0);
    expect(wheelIndexFromOffset(-50, 60)).toBe(0);
    expect(wheelIndexFromOffset(9e9, 24)).toBe(24 * WHEEL_LOOPS - 1);
  });
  it("giá trị vòng quanh: 23 → 00, 59 → 00, kéo lên dưới 0", () => {
    expect(wheelValueFromOffset(23 * R, 24)).toBe(23);
    expect(wheelValueFromOffset(24 * R, 24)).toBe(0);
    expect(wheelValueFromOffset(25 * R, 24)).toBe(1);
    expect(wheelValueFromOffset(59 * R, 60)).toBe(59);
    expect(wheelValueFromOffset(60 * R, 60)).toBe(0);
    expect(wheelValueFromOffset(-R, 60)).toBe(0);
  });
  it("offset vòng giữa đúng giá trị và không bị khoảng trống đầu/cuối", () => {
    for (const [count, v] of [
      [24, 0],
      [24, 23],
      [60, 0],
      [60, 59],
      [60, 37],
    ] as const) {
      const y = wheelCenterOffset(v, count);
      expect(wheelValueFromOffset(y, count)).toBe(v);
      expect(y).toBeGreaterThanOrEqual(Math.floor(WHEEL_LOOPS / 2) * count * R);
      expect(y).toBeLessThan((Math.floor(WHEEL_LOOPS / 2) + 1) * count * R);
    }
  });
  it("đường ngắn nhất qua biên", () => {
    expect(wheelShortestDelta(23, 0, 24)).toBe(1);
    expect(wheelShortestDelta(0, 23, 24)).toBe(-1);
    expect(wheelShortestDelta(58, 2, 60)).toBe(4);
    expect(wheelShortestDelta(2, 58, 60)).toBe(-4);
    expect(wheelShortestDelta(0, 12, 24)).toBe(12);
    expect(wheelShortestDelta(5, 5, 60)).toBe(0);
  });
  it("offset đích theo đường ngắn nhất từ vị trí hiện tại", () => {
    const from = wheelCenterOffset(23, 24);
    expect(wheelTargetOffset(from, 0, 24)).toBe(from + R);
    const from2 = wheelCenterOffset(1, 60);
    expect(wheelTargetOffset(from2, 59, 60)).toBe(from2 - 2 * R);
    expect(wheelValueFromOffset(wheelTargetOffset(from2, 59, 60), 60)).toBe(59);
  });
  it("kẹp offset đích trong danh sách đã render", () => {
    const total = 24 * WHEEL_LOOPS;
    // Ở sát đầu: đích nằm trước chỉ số 0 → kẹp về 0.
    expect(wheelTargetOffset(0, 23, 24)).toBe(0);
    // Ở sát cuối: đích nằm sau chỉ số cuối → kẹp về cuối.
    const last = (total - 1) * R;
    expect(wheelTargetOffset(last, 0, 24)).toBe((total - 1) * R);
    expect(wheelTargetOffset(last, 22, 24)).toBeLessThanOrEqual(last);
    for (const v of [0, 5, 23]) {
      const y = wheelTargetOffset(wheelCenterOffset(12, 24), v, 24);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual((total - 1) * R);
    }
  });
  it("nhảy ngầm về vòng giữa chỉ khi đã ra ngoài vòng giữa", () => {
    const mid = wheelCenterOffset(10, 24);
    expect(wheelRecenterOffset(mid, 24)).toBeNull();
    const outside = mid + 24 * R; // vòng kế tiếp, cùng giá trị
    expect(wheelRecenterOffset(outside, 24)).toBe(mid);
    const first = 3 * R; // vòng đầu
    const back = wheelRecenterOffset(first, 24);
    expect(back).not.toBeNull();
    expect(wheelValueFromOffset(back ?? 0, 24)).toBe(3);
  });
});

describe("lịch 3 tầng", () => {
  const view = { year: 2026, month: 11 };
  it("bắt đầu ở tầng ngày, tiêu đề 'Tháng 11, 2026' bấm được", () => {
    const nav = initialCalendarNav(view);
    expect(nav.level).toBe("day");
    expect(calendarTitle(nav)).toBe("Tháng 11, 2026");
    expect(calendarTitleIsButton(nav)).toBe(true);
  });
  it("bấm tiêu đề: ngày → tháng ('2026') → năm (2017–2028, không bấm được)", () => {
    const m = calendarReduce(initialCalendarNav(view), { type: "title" });
    expect(m.level).toBe("month");
    expect(calendarTitle(m)).toBe("2026");
    expect(calendarTitleIsButton(m)).toBe(true);
    const y = calendarReduce(m, { type: "title" });
    expect(y.level).toBe("year");
    expect(calendarTitle(y)).toBe("2017\u20132028");
    expect(calendarTitleIsButton(y)).toBe(false);
    expect(calendarReduce(y, { type: "title" })).toBe(y);
    expect(yearPageStart(2026)).toBe(2017);
  });
  it("chọn năm → lưới tháng của năm đó; chọn tháng → lưới ngày của tháng đó", () => {
    const y = calendarReduce(
      calendarReduce(initialCalendarNav(view), { type: "title" }),
      { type: "title" },
    );
    const m = calendarReduce(y, { type: "pickYear", year: 2024 });
    expect(m).toMatchObject({ level: "month", year: 2024 });
    const d = calendarReduce(m, { type: "pickMonth", month: 3 });
    expect(d).toMatchObject({ level: "day", year: 2024, month: 3 });
  });
  it("‹ › đổi tháng / năm / 12 năm", () => {
    const day = initialCalendarNav(view);
    expect(calendarReduce(day, { type: "prev" })).toMatchObject({
      year: 2026,
      month: 10,
    });
    const month = calendarReduce(day, { type: "title" });
    expect(calendarReduce(month, { type: "prev" }).year).toBe(2025);
    const year = calendarReduce(month, { type: "title" });
    expect(calendarReduce(year, { type: "prev" }).yearStart).toBe(2005);
  });
  it("‹ › đi được tới tương lai, chặn ở năm 2100 và 2000", () => {
    const day = initialCalendarNav(view);
    expect(calendarCanStep(day, 1)).toBe(true);
    expect(calendarCanStep(day, -1)).toBe(true);
    const month = calendarReduce(day, { type: "title" });
    expect(calendarCanStep(month, 1)).toBe(true);
    const year = calendarReduce(month, { type: "title" });
    expect(calendarCanStep(year, 1)).toBe(true); // 2029–2040
    expect(calendarCanStep({ ...day, year: 2100, month: 12 }, 1)).toBe(false);
    expect(calendarCanStep({ ...day, year: 2100, month: 11 }, 1)).toBe(true);
    expect(calendarCanStep({ ...day, year: 2000, month: 1 }, -1)).toBe(false);
    expect(calendarCanStep({ ...month, year: 2100 }, 1)).toBe(false);
    expect(calendarCanStep({ ...year, yearStart: 2089 }, 1)).toBe(false); // 2101 > 2100
    expect(calendarCanStep({ ...year, yearStart: 2088 }, 1)).toBe(true);
    expect(calendarCanStep({ ...year, yearStart: 2000 }, -1)).toBe(false);
    // Còn năm 2000–2004 ở trang cuối phía dưới: vẫn lùi được, và kẹp ở 2000.
    expect(calendarCanStep({ ...year, yearStart: 2005 }, -1)).toBe(true);
    expect(
      calendarReduce({ ...year, yearStart: 2005 }, { type: "prev" }).yearStart,
    ).toBe(2000);
  });
  it("lưới năm khoá năm ngoài 2000–2100", () => {
    expect(
      yearPickGrid(2095, NOW, NOW)
        .filter((c) => c.disabled)
        .map((c) => c.value),
    ).toEqual([2101, 2102, 2103, 2104, 2105, 2106]);
    expect(yearPickGrid(2000, NOW, NOW).some((c) => c.disabled)).toBe(false);
  });
  it("lưới 12 tháng: đang chọn và hiện tại, không có ô nào bị khoá", () => {
    const g = monthPickGrid(2026, "2026-09-05T10:00:00+07:00", NOW);
    expect(g).toHaveLength(12);
    expect(g[0]?.label).toBe("T1");
    expect(g.find((c) => c.value === 9)?.selected).toBe(true);
    expect(g.find((c) => c.value === 11)?.today).toBe(true);
    expect(monthPickGrid(2025, NOW, NOW).some((c) => c.selected)).toBe(false);
    expect(monthPickGrid(2027, NOW, NOW).some((c) => c.today)).toBe(false);
  });
  it("lưới 12 năm", () => {
    const g = yearPickGrid(2017, "2024-01-01T00:00:00+07:00", NOW);
    expect(g.map((c) => c.value)).toEqual([
      2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028,
    ]);
    expect(g.find((c) => c.value === 2024)?.selected).toBe(true);
    expect(g.find((c) => c.value === 2026)?.today).toBe(true);
  });
});

describe("cuộn chuột bánh xe và nhập giờ trực tiếp", () => {
  const R = WHEEL_ROW_HEIGHT;

  it("chuẩn hoá deltaY theo pixel/line/page và kẹp offset", () => {
    expect(normalizeWheelDeltaPx(12, 0)).toBe(12);
    expect(normalizeWheelDeltaPx(1, 1, R)).toBe(R);
    expect(normalizeWheelDeltaPx(-1, 2, R, R * 5)).toBe(-R * 5);
    expect(wheelClampOffset(-10, 24, R)).toBe(0);
    expect(wheelClampOffset(999_999, 24, R)).toBe((24 * WHEEL_LOOPS - 1) * R);
  });

  it("wheelSnapIndexFromGesture tiến 1 bước khi lăn chuột nhẹ và snap đúng khi cuộn xa", () => {
    const start = wheelCenterOffset(10, 24, R);
    const startIdx = wheelIndexFromOffset(start, 24, R);
    // Lăn xuống 10px (< nửa hàng 22px) -> vẫn tiến 1 hàng
    expect(wheelSnapIndexFromGesture(start, start + 10, 24, R)).toBe(
      startIdx + 1,
    );
    // Lăn lên 8px -> lùi 1 hàng
    expect(wheelSnapIndexFromGesture(start, start - 8, 24, R)).toBe(
      startIdx - 1,
    );
    // Nhích cực nhỏ < 4px -> giữ nguyên
    expect(wheelSnapIndexFromGesture(start, start + 2, 24, R)).toBe(startIdx);
    // Cuộn xa 3 hàng -> lấy đúng endIdx
    expect(wheelSnapIndexFromGesture(start, start + 3 * R, 24, R)).toBe(
      startIdx + 3,
    );
  });

  it("parseTimeInput chấp nhận các định dạng hợp lệ và từ chối ca sai", () => {
    expect(parseTimeInput("10:44")).toEqual({ hour: 10, minute: 44 });
    expect(parseTimeInput("1044")).toEqual({ hour: 10, minute: 44 });
    expect(parseTimeInput("944")).toEqual({ hour: 9, minute: 44 });
    expect(parseTimeInput("9:5")).toEqual({ hour: 9, minute: 5 });
    expect(parseTimeInput("9h5")).toEqual({ hour: 9, minute: 5 });
    expect(parseTimeInput("21h")).toEqual({ hour: 21, minute: 0 });
    expect(parseTimeInput(" 0H05 ")).toEqual({ hour: 0, minute: 5 });
    expect(parseTimeInput("23:59")).toEqual({ hour: 23, minute: 59 });

    expect(parseTimeInput("")).toBeNull();
    expect(parseTimeInput("   ")).toBeNull();
    expect(parseTimeInput("24:00")).toBeNull();
    expect(parseTimeInput("10:60")).toBeNull();
    expect(parseTimeInput("2560")).toBeNull();
    expect(parseTimeInput("999")).toBeNull();
    expect(parseTimeInput("abc")).toBeNull();
  });

  it("commitTimeInput chuẩn hoá HH:MM khi hợp lệ và giữ giá trị cũ khi sai", () => {
    const base = "2026-12-01T10:44:00+07:00";
    expect(commitTimeInput(base, "9h5")).toEqual({
      vnIso: "2026-12-01T09:05:00+07:00",
      text: "09:05",
      valid: true,
    });
    expect(commitTimeInput(base, "25:99")).toEqual({
      vnIso: base,
      text: "10:44",
      valid: false,
    });
    expect(commitTimeInput(base, "")).toEqual({
      vnIso: base,
      text: "10:44",
      valid: false,
    });
  });
});
