import { describe, expect, it } from "vitest";
import type { PositionEntry } from "./position";
import {
  daysBetweenInclusive,
  investValueSeries,
  isPriceStale,
  type PricePoint,
  priceOnOrBefore,
  shiftMonths,
  sortPricePoints,
  todayPriceChange,
} from "./valuation";

const p = (date: string, buy: number, fetchedAt = `${date}T10:00:00Z`) => ({
  date,
  buy,
  sell: buy + 300_000,
  fetchedAt,
});

describe("prices", () => {
  const sorted = sortPricePoints([
    p("2026-12-03", 8_300_000),
    p("2026-12-01", 8_100_000),
    p("2026-12-02", 8_200_000),
  ]);

  it("sortPricePoints orders by date (then fetchedAt)", () => {
    expect(sorted.map((x) => x.date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
  });

  it("priceOnOrBefore carries the previous day forward, undefined before the first", () => {
    expect(priceOnOrBefore(sorted, "2026-11-30")).toBeUndefined();
    expect(priceOnOrBefore(sorted, "2026-12-01")?.buy).toBe(8_100_000);
    expect(priceOnOrBefore(sorted, "2026-12-02")?.buy).toBe(8_200_000);
    expect(priceOnOrBefore(sorted, "2026-12-10")?.buy).toBe(8_300_000);
    expect(priceOnOrBefore([], "2026-12-10")).toBeUndefined();
  });

  it("isPriceStale: older than 24 h", () => {
    const now = "2026-12-03T10:00:00Z";
    expect(isPriceStale("2026-12-02T10:00:00Z", now)).toBe(false);
    expect(isPriceStale("2026-12-02T09:59:59Z", now)).toBe(true);
    expect(isPriceStale("2026-12-03T16:00:00+07:00", now)).toBe(false);
    expect(isPriceStale("not a date", now)).toBe(true);
  });

  it("todayPriceChange = held × (buy today − buy yesterday), latest on or before each day", () => {
    expect(todayPriceChange(2_000, sorted, "2026-12-03")).toBe(200_000);
    // no price today: today = yesterday's price → 0
    expect(todayPriceChange(2_000, sorted, "2026-12-05")).toBe(0);
    // no price yesterday → unknown
    expect(todayPriceChange(2_000, sorted, "2026-12-01")).toBeNull();
    expect(todayPriceChange(0, sorted, "2026-12-01")).toBe(0);
  });
});

describe("dates", () => {
  it("daysBetweenInclusive", () => {
    expect(daysBetweenInclusive("2026-11-29", "2026-12-02")).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
    expect(daysBetweenInclusive("2026-12-02", "2026-12-01")).toEqual([]);
  });
  it("shiftMonths clamps to the month's last day", () => {
    expect(shiftMonths("2026-12-01", -1)).toBe("2026-11-01");
    expect(shiftMonths("2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftMonths("2024-03-31", -1)).toBe("2024-02-29");
    expect(shiftMonths("2026-01-15", -3)).toBe("2025-10-15");
    expect(shiftMonths("2026-12-01", -12)).toBe("2025-12-01");
  });
});

describe("investValueSeries", () => {
  const entry = (
    id: string,
    kind: PositionEntry["kind"],
    qtyMilli: number,
    amount: number,
    occurredAt: string,
  ): PositionEntry => ({ id, kind, qtyMilli, amount, occurredAt });
  const days = daysBetweenInclusive("2026-12-01", "2026-12-05");

  it("held of the day × that day's buy price, previous price carried, cost before any price", () => {
    const prices: PricePoint[] = [
      p("2026-12-02", 8_200_000),
      p("2026-12-04", 8_400_000),
    ];
    const v = investValueSeries(
      [
        {
          entries: [
            entry("a", "buy", 2_000, 16_700_000, "2026-12-01T10:00:00+07:00"),
            entry("b", "sell", 1_000, 8_500_000, "2026-12-04T23:59:00+07:00"),
          ],
          prices,
        },
      ],
      days,
    );
    expect(v).toEqual([
      16_700_000, // 01: no price yet → cost
      16_400_000, // 02: 2 chỉ × 8.2tr
      16_400_000, // 03: carried
      8_400_000, // 04: sold 1 chỉ that evening → 1 × 8.4tr
      8_400_000, // 05
    ]);
  });

  it("sums positions, each with its own prices only (no mixing shops)", () => {
    const pq = {
      entries: [
        entry("a", "buy", 1_000, 8_000_000, "2026-12-01T09:00:00+07:00"),
      ],
      prices: [p("2026-12-01", 8_100_000)],
    };
    const pnj = {
      entries: [
        entry("b", "buy", 1_000, 8_000_000, "2026-12-03T09:00:00+07:00"),
      ],
      prices: [p("2026-12-01", 7_900_000)],
    };
    expect(investValueSeries([pq, pnj], days)).toEqual([
      8_100_000,
      8_100_000,
      8_100_000 + 7_900_000,
      8_100_000 + 7_900_000,
      8_100_000 + 7_900_000,
    ]);
  });
});
