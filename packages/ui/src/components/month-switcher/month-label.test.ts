import { describe, expect, it } from "vitest";
import {
  monthFullLabel,
  monthNameLabel,
  monthYearLabel,
  parseMonthKey,
} from "./month-label";

describe("parseMonthKey", () => {
  it("parses valid keys", () => {
    expect(parseMonthKey("2026-11")).toEqual({ year: 2026, month: 11 });
    expect(parseMonthKey("2026-01")).toEqual({ year: 2026, month: 1 });
  });

  it("rejects malformed keys", () => {
    for (const bad of [
      "",
      "2026-13",
      "2026-00",
      "2026-1",
      "26-11",
      "2026/11",
    ]) {
      expect(parseMonthKey(bad)).toBeNull();
    }
  });
});

describe("month labels", () => {
  it("formats Vietnamese labels without a leading zero", () => {
    expect(monthYearLabel("2026-11")).toBe("2026");
    expect(monthNameLabel("2026-11")).toBe("Tháng 11");
    expect(monthNameLabel("2026-03")).toBe("Tháng 3");
    expect(monthFullLabel("2026-11")).toBe("Tháng 11, 2026");
  });

  it("falls back to the raw key when invalid", () => {
    expect(monthNameLabel("oops")).toBe("oops");
    expect(monthFullLabel("oops")).toBe("oops");
  });
});
