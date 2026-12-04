import { describe, expect, it } from "vitest";
import { monthsUntilDeadline } from "./calc";

describe("monthsUntilDeadline", () => {
  it("đếm số tháng còn lại có xét ngày trong tháng", () => {
    expect(monthsUntilDeadline("2026-12-20", "2027-06-01")).toBe(5);
    expect(monthsUntilDeadline("2026-12-02", "2027-07-31")).toBe(7);
    expect(monthsUntilDeadline("2026-12-02", "2027-01-02")).toBe(1);
  });

  it("trả null khi hạn đã đến hoặc qua", () => {
    expect(monthsUntilDeadline("2026-12-02", "2026-12-02")).toBeNull();
    expect(monthsUntilDeadline("2026-12-02", "2026-12-01")).toBeNull();
  });
});
