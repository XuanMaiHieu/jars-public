import { describe, expect, it } from "vitest";
import {
  buildBillDueDayRows,
  buildBillMonthGrid,
  canPrevBillYear,
  formatMonthDisplay,
  parseYearMonth,
} from "./bill-date-picker-logic";

describe("bill-date-picker-logic", () => {
  it("parse và hiển thị tháng kết thúc dạng Tháng MM/YYYY hoặc Lặp mãi", () => {
    expect(parseYearMonth("2026-12")).toEqual({ year: 2026, month: 12 });
    expect(parseYearMonth("2026-13")).toBeNull();
    expect(formatMonthDisplay("2026-12")).toBe("Tháng 12/2026");
    expect(formatMonthDisplay("")).toBe("Lặp mãi");
  });

  it("tạo lưới 12 tháng T1–T12 và khoá các tháng trước minMonth", () => {
    const grid = buildBillMonthGrid(2026, "2026-12", "2026-10");
    expect(grid).toHaveLength(12);
    expect(grid[8]?.disabled).toBe(true); // T9
    expect(grid[9]?.disabled).toBe(false); // T10
    expect(grid[11]?.selected).toBe(true); // T12
    expect(canPrevBillYear(2026, "2026-10")).toBe(false);
    expect(canPrevBillYear(2027, "2026-10")).toBe(true);
  });

  it("tạo lưới ngày chi 1–31 gồm 5 hàng 7 cột đều nhau", () => {
    const rows = buildBillDueDayRows();
    expect(rows).toHaveLength(5);
    for (const r of rows) expect(r).toHaveLength(7);
    expect(rows[0]?.map((c) => c.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(rows[4]?.map((c) => c.day)).toEqual([
      29,
      30,
      31,
      null,
      null,
      null,
      null,
    ]);
  });
});
