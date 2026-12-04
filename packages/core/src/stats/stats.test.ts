import { describe, expect, it } from "vitest";
import { addDays, resolvePeriod, startOfWeek } from "./period";
import { buildSeries, percentChange } from "./series";

describe("startOfWeek / addDays", () => {
  it("Monday-based weeks", () => {
    expect(startOfWeek("2026-11-16")).toBe("2026-11-16"); // Monday
    expect(startOfWeek("2026-11-15")).toBe("2026-11-09"); // Sunday
    expect(startOfWeek("2026-11-12")).toBe("2026-11-09");
  });
  it("crosses month/year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });
  it("rejects invalid dates", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow();
    expect(() => startOfWeek("nope")).toThrow();
  });
});

interface Case {
  name: string;
  period: "week" | "month" | "year";
  anchor: string;
  today: string;
  len: number;
  prevLen: number;
  from: string;
  to: string;
  prevFrom: string;
  todayIndex: number | null;
  elapsed: number;
}

const CASES: Case[] = [
  {
    name: "month 31d, prev 30d, current",
    period: "month",
    anchor: "2026-10-10",
    today: "2026-10-16",
    len: 31,
    prevLen: 30,
    from: "2026-10-01",
    to: "2026-10-31",
    prevFrom: "2026-09-01",
    todayIndex: 15,
    elapsed: 16,
  },
  {
    name: "month 30d, prev 31d (prev longer)",
    period: "month",
    anchor: "2026-11-16",
    today: "2026-11-16",
    len: 30,
    prevLen: 31,
    from: "2026-11-01",
    to: "2026-11-30",
    prevFrom: "2026-10-01",
    todayIndex: 15,
    elapsed: 16,
  },
  {
    name: "month 28d (non-leap Feb), prev 31d",
    period: "month",
    anchor: "2026-02-01",
    today: "2026-02-20",
    len: 28,
    prevLen: 31,
    from: "2026-02-01",
    to: "2026-02-28",
    prevFrom: "2026-01-01",
    todayIndex: 19,
    elapsed: 20,
  },
  {
    name: "month 29d (leap Feb), past",
    period: "month",
    anchor: "2028-02-29",
    today: "2028-03-05",
    len: 29,
    prevLen: 31,
    from: "2028-02-01",
    to: "2028-02-29",
    prevFrom: "2028-01-01",
    todayIndex: null,
    elapsed: 29,
  },
  {
    name: "month March: prev (Feb) shorter",
    period: "month",
    anchor: "2026-03-30",
    today: "2026-03-30",
    len: 31,
    prevLen: 28,
    from: "2026-03-01",
    to: "2026-03-31",
    prevFrom: "2026-02-01",
    todayIndex: 29,
    elapsed: 30,
  },
  {
    name: "week spanning 2 months, past",
    period: "week",
    anchor: "2026-11-01",
    today: "2026-11-16",
    len: 7,
    prevLen: 7,
    from: "2026-10-26",
    to: "2026-11-01",
    prevFrom: "2026-10-19",
    todayIndex: null,
    elapsed: 7,
  },
  {
    name: "week spanning 2 years, current (Fri)",
    period: "week",
    anchor: "2027-01-01",
    today: "2027-01-01",
    len: 7,
    prevLen: 7,
    from: "2026-12-28",
    to: "2027-01-03",
    prevFrom: "2026-12-21",
    todayIndex: 4,
    elapsed: 5,
  },
  {
    name: "week current, Sunday is index 6",
    period: "week",
    anchor: "2026-11-15",
    today: "2026-11-15",
    len: 7,
    prevLen: 7,
    from: "2026-11-09",
    to: "2026-11-15",
    prevFrom: "2026-11-02",
    todayIndex: 6,
    elapsed: 7,
  },
  {
    name: "year current (Nov)",
    period: "year",
    anchor: "2026-03-03",
    today: "2026-11-16",
    len: 12,
    prevLen: 12,
    from: "2026-01-01",
    to: "2026-12-31",
    prevFrom: "2025-01-01",
    todayIndex: 10,
    elapsed: 11,
  },
  {
    name: "year past",
    period: "year",
    anchor: "2024-06-01",
    today: "2026-11-16",
    len: 12,
    prevLen: 12,
    from: "2024-01-01",
    to: "2024-12-31",
    prevFrom: "2023-01-01",
    todayIndex: null,
    elapsed: 12,
  },
  {
    name: "future month: nothing elapsed",
    period: "month",
    anchor: "2026-12-01",
    today: "2026-11-16",
    len: 31,
    prevLen: 30,
    from: "2026-12-01",
    to: "2026-12-31",
    prevFrom: "2026-11-01",
    todayIndex: null,
    elapsed: 0,
  },
];

describe("resolvePeriod", () => {
  for (const c of CASES) {
    it(c.name, () => {
      const r = resolvePeriod(c.period, c.anchor, c.today);
      expect(r.keys).toHaveLength(c.len);
      expect(r.prevKeys).toHaveLength(c.prevLen);
      expect(r.from).toBe(c.from);
      expect(r.to).toBe(c.to);
      expect(r.prevFrom).toBe(c.prevFrom);
      expect(r.todayIndex).toBe(c.todayIndex);
      expect(r.elapsed).toBe(c.elapsed);
    });
  }

  it("leap year: prev of March 2028 has 29 days; year keys are YYYY-MM", () => {
    expect(
      resolvePeriod("month", "2028-03-10", "2028-03-10").prevKeys,
    ).toHaveLength(29);
    expect(resolvePeriod("year", "2028-03-10", "2028-03-10").keys[0]).toBe(
      "2028-01",
    );
  });
});

describe("buildSeries", () => {
  it("cumulative cut at today", () => {
    expect(buildSeries([5, 0, 3, 2], { cumulative: true, cutAt: 2 })).toEqual([
      5,
      5,
      8,
      null,
    ]);
  });
  it("non-cumulative keeps per-bucket values", () => {
    expect(buildSeries([5, 0, 3], { cumulative: false, cutAt: null })).toEqual([
      5, 0, 3,
    ]);
  });
  it("no cut for past periods", () => {
    expect(buildSeries([1, 1, 1], { cumulative: true, cutAt: null })).toEqual([
      1, 2, 3,
    ]);
  });
  it("prev series longer than current stays independent", () => {
    expect(buildSeries([1, 2, 3, 4], { cumulative: true, cutAt: 1 })).toEqual([
      1,
      3,
      null,
      null,
    ]);
  });
  it("empty", () => {
    expect(buildSeries([], { cumulative: true, cutAt: 0 })).toEqual([]);
  });
});

describe("percentChange", () => {
  it("matches the real examples (+42%, +44%, -2%)", () => {
    expect(percentChange(8_889_667, 6_257_606)).toBe(42);
    expect(percentChange(5_193_000, 3_601_667)).toBe(44);
    expect(percentChange(113_782_207, 116_388_900)).toBe(-2);
  });
  it("null when prev is 0", () => {
    expect(percentChange(100, 0)).toBeNull();
    expect(percentChange(0, 0)).toBeNull();
  });
  it("zero change", () => {
    expect(percentChange(50, 50)).toBe(0);
  });
});
