import { describe, expect, it } from "vitest";
import { initialCalendarNav } from "../transaction-form/calendar-logic";
import {
  buildGoalDayGrid,
  formatPickedYmdToDmy,
  parseGoalDateOrToday,
} from "./goal-deadline-picker-logic";

describe("goal-deadline-picker-logic", () => {
  it("parse ngày dd/mm/yyyy hợp lệ hoặc fallback về today", () => {
    expect(parseGoalDateOrToday("20/12/2027", "2026-12-07")).toBe("2027-12-20");
    expect(parseGoalDateOrToday("99/99/2027", "2026-12-07")).toBe("2026-12-07");
    expect(parseGoalDateOrToday("", "2026-12-07")).toBe("2026-12-07");
  });

  it("định dạng ngày được chọn sang dd/mm/yyyy có đệm 0", () => {
    expect(formatPickedYmdToDmy(2027, 6, 5)).toBe("05/06/2027");
    expect(formatPickedYmdToDmy(2027, 12, 20)).toBe("20/12/2027");
  });

  it("tạo lưới 7 cột theo tuần T2–CN và đánh dấu đúng ngày được chọn", () => {
    const nav = initialCalendarNav({ year: 2027, month: 12 });
    const rows = buildGoalDayGrid(nav, "2027-12-20", "2026-12-07");
    expect(rows.length).toBeGreaterThanOrEqual(4);
    for (const r of rows) expect(r).toHaveLength(7);
    const flat = rows.flat();
    expect(flat.find((c) => c.day === 20)?.selected).toBe(true);
    expect(flat.find((c) => c.day === 19)?.selected).toBe(false);
  });
});
