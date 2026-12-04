import { describe, expect, it } from "vitest";
import {
  applyEntry,
  averageCostPerChi,
  averageCostPerUnit,
  computePosition,
  EMPTY_POSITION,
  firstNegativeHolding,
  formatQtyMilli,
  investmentEntryEffect,
  mulDivRound,
  type PositionEntry,
  sortPositionEntries,
  valueAtPrice,
} from "./position";

let seq = 0;
const e = (
  kind: PositionEntry["kind"],
  qtyMilli: number,
  amount: number,
  occurredAt: string,
  id = `e${String(++seq).padStart(3, "0")}`,
): PositionEntry => ({ id, kind, qtyMilli, amount, occurredAt });

const D = (day: number, hh = "09") =>
  `2026-12-${String(day).padStart(2, "0")}T${hh}:00:00+07:00`;

describe("mulDivRound (half up, exact on BigInt)", () => {
  it("rounds .5 up and below .5 down", () => {
    expect(mulDivRound(10, 1, 4)).toBe(3); // 2.5 → 3
    expect(mulDivRound(10, 1, 3)).toBe(3); // 3.33 → 3
    expect(mulDivRound(20, 1, 3)).toBe(7); // 6.67 → 7
    expect(mulDivRound(0, 5, 7)).toBe(0);
  });
  it("is exact beyond the float safe range of the product", () => {
    // 9e12 × 3e3 = 2.7e16 > MAX_SAFE_INTEGER
    expect(mulDivRound(9_000_000_000_001, 3_000, 9_000)).toBe(
      3_000_000_000_000,
    );
  });
  it("rejects a divisor ≤ 0", () => {
    expect(() => mulDivRound(1, 1, 0)).toThrow();
  });
});

describe("weighted-average cost (PRD-06 §3)", () => {
  it("several buys add quantity and cost", () => {
    const s = computePosition([
      e("buy", 2_000, 16_600_000, D(1)),
      e("buy", 1_000, 8_500_000, D(2)),
    ]);
    expect(s).toMatchObject({
      heldMilli: 3_000,
      cost: 25_100_000,
      realizedPnl: 0,
      totalBought: 25_100_000,
      totalSold: 0,
    });
    // 25.100.000 / 3 chỉ = 8.366.666,67 → 8.366.667
    expect(averageCostPerChi(s)).toBe(8_366_667);
  });

  it("partial sell takes cost × sold / held (rounded half up) and books the realized P/L", () => {
    const s = computePosition([
      e("buy", 2_000, 16_600_000, D(1)),
      e("buy", 1_000, 8_500_000, D(2)),
      e("sell", 1_000, 9_000_000, D(3)),
    ]);
    // share = round(25.100.000 × 1000 / 3000) = round(8.366.666,67) = 8.366.667
    expect(s.heldMilli).toBe(2_000);
    expect(s.cost).toBe(25_100_000 - 8_366_667);
    expect(s.realizedPnl).toBe(9_000_000 - 8_366_667);
    expect(s.totalSold).toBe(9_000_000);
  });

  it("selling everything takes the whole remaining cost (no rounding residue)", () => {
    const s = computePosition([
      e("buy", 3_000, 10_000_000, D(1)),
      e("sell", 1_000, 3_500_000, D(2)), // share round(3.333.333,33) = 3.333.333
      e("sell", 1_000, 3_500_000, D(3)), // share round(6.666.667 / 2) = 3.333.334 (…3,5 up)
      e("sell", 1_000, 3_500_000, D(4)), // the rest = 3.333.333
    ]);
    expect(s.heldMilli).toBe(0);
    expect(s.cost).toBe(0);
    // Σ shares = 10.000.000 exactly → realized = 10.500.000 − 10.000.000
    expect(s.realizedPnl).toBe(500_000);
    expect(averageCostPerChi(s)).toBeNull();
  });

  it("buying again after selling out starts a fresh average", () => {
    const s = computePosition([
      e("buy", 1_000, 8_000_000, D(1)),
      e("sell", 1_000, 7_900_000, D(2)),
      e("buy", 2_000, 17_000_000, D(3)),
    ]);
    expect(s).toMatchObject({
      heldMilli: 2_000,
      cost: 17_000_000,
      realizedPnl: -100_000,
    });
    expect(averageCostPerChi(s)).toBe(8_500_000);
  });

  it("half-chỉ quantities and an odd cost round half up", () => {
    // 0,5 chỉ for 4.150.001 then sell 0,25 chỉ: share = round(2.075.000,5) = 2.075.001
    const s = computePosition([
      e("buy", 500, 4_150_001, D(1)),
      e("sell", 250, 2_100_000, D(2)),
    ]);
    expect(s.cost).toBe(4_150_001 - 2_075_001);
    expect(s.realizedPnl).toBe(2_100_000 - 2_075_001);
  });

  it("is order independent on input (entries sorted by time, buys before sells at the same instant)", () => {
    const buy = e("buy", 1_000, 8_000_000, D(5), "z-buy");
    const sell = e("sell", 1_000, 8_200_000, D(5), "a-sell");
    expect(sortPositionEntries([sell, buy]).map((x) => x.id)).toEqual([
      "z-buy",
      "a-sell",
    ]);
    expect(firstNegativeHolding([sell, buy])).toBeNull();
    expect(computePosition([sell, buy]).realizedPnl).toBe(200_000);
  });

  it("orders by instant, not by string (Z vs +07:00)", () => {
    const early = e("buy", 1_000, 1, "2026-12-01T01:00:00Z", "b"); // 08:00 VN
    const late = e("sell", 1_000, 1, "2026-12-01T09:00:00+07:00", "a");
    expect(sortPositionEntries([late, early]).map((x) => x.id)).toEqual([
      "b",
      "a",
    ]);
  });

  it("a sell from an empty holding (bad synced data) takes no cost", () => {
    const s = applyEntry(EMPTY_POSITION, {
      kind: "sell",
      qtyMilli: 1_000,
      amount: 5_000,
    });
    expect(s).toMatchObject({ heldMilli: -1_000, cost: 0, realizedPnl: 5_000 });
  });
});

describe("firstNegativeHolding (PRD-06 §8 #1, #2)", () => {
  it("null while the held quantity never drops below 0", () => {
    expect(
      firstNegativeHolding([
        e("buy", 2_000, 1, D(1)),
        e("sell", 2_000, 1, D(2)),
      ]),
    ).toBeNull();
  });
  it("finds a sell above what is held at that time, even if a later buy covers it", () => {
    const early = e("sell", 1_000, 1, D(2), "s1");
    const r = firstNegativeHolding([
      e("buy", 500, 1, D(1)),
      early,
      e("buy", 5_000, 1, D(3)),
    ]);
    expect(r?.entry.id).toBe("s1");
    expect(r?.heldMilli).toBe(-500);
  });
});

describe("value and cash effect", () => {
  it("valueAtPrice = held × price per chỉ / 1000, rounded half up", () => {
    expect(valueAtPrice(2_000, 8_300_000)).toBe(16_600_000);
    expect(valueAtPrice(1, 8_300_500)).toBe(8_301); // 8.300,5 → 8.301
    expect(valueAtPrice(0, 8_300_000)).toBe(0);
    expect(valueAtPrice(-1, 8_300_000)).toBe(0);
  });
  it("buy lowers cash, sell raises it", () => {
    expect(investmentEntryEffect("buy", 16_600_000)).toBe(-16_600_000);
    expect(investmentEntryEffect("sell", 9_000_000)).toBe(9_000_000);
  });
});

describe("formatQtyMilli (PRD-06 §3)", () => {
  it.each([
    [2_000, "2 chỉ"],
    [500, "0,5 chỉ"],
    [1_250, "1,25 chỉ"],
    [10_000, "1 lượng"],
    [12_000, "1 lượng 2 chỉ"],
    [12_500, "1 lượng 2,5 chỉ"],
    [0, "0 chỉ"],
    [-500, "−0,5 chỉ"],
  ])("%d → %s", (q, label) => {
    expect(formatQtyMilli(q)).toBe(label);
  });
  it("rejects non-integers", () => {
    expect(() => formatQtyMilli(1.5)).toThrow();
  });
  it.each([
    [266_667, "26,6667 lượng"],
    [10_000, "1 lượng"],
    [1_000, "0,1 lượng"],
  ])("formats silver %d → %s", (q, label) => {
    expect(formatQtyMilli(q, "silver")).toBe(label);
  });
});

describe("averageCostPerUnit", () => {
  it("keeps gold per chỉ and makes silver per lượng", () => {
    const state = computePosition([e("buy", 10_000, 15_000_000, D(1))]);
    expect(averageCostPerChi(state)).toBe(1_500_000);
    expect(averageCostPerUnit(state, "gold")).toBe(1_500_000);
    expect(averageCostPerUnit(state, "silver")).toBe(15_000_000);
  });
});
