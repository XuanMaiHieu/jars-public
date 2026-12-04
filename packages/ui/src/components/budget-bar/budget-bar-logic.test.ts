import { describe, expect, it } from "vitest";
import { budgetBarGeometry } from "./budget-bar-logic";

describe("budgetBarGeometry", () => {
  it("giữ nguyên giá trị trong khoảng, làm tròn 1 chữ số", () => {
    expect(budgetBarGeometry(10.34, 53.33)).toEqual({
      fillPct: 10.3,
      markPct: 53.3,
    });
  });

  it("vượt 100% thì thanh đầy, không tràn", () => {
    expect(budgetBarGeometry(137.5, 50).fillPct).toBe(100);
  });

  it("chưa có hạn mức (pct null) thì thanh rỗng", () => {
    expect(budgetBarGeometry(null, null)).toEqual({
      fillPct: 0,
      markPct: null,
    });
  });

  it("vạch hôm nay: null thì không vẽ, ngoài khoảng thì kẹp lại", () => {
    expect(budgetBarGeometry(20, null).markPct).toBeNull();
    expect(budgetBarGeometry(20, 130).markPct).toBe(100);
    expect(budgetBarGeometry(-5, -2)).toEqual({ fillPct: 0, markPct: 0 });
  });
});
