import { describe, expect, it } from "vitest";
import {
  areaPath,
  formatAxisMoney,
  linePath,
  niceTicks,
  selectedDots,
} from "./line-chart-logic";

describe("niceTicks", () => {
  it("khớp design: 8,9tr → 0/5tr/10tr", () => {
    expect(niceTicks(8_889_667)).toEqual({
      max: 10_000_000,
      step: 5_000_000,
      ticks: [0, 5_000_000, 10_000_000],
    });
  });
  it("12tr → bước 5tr, trần 15tr", () => {
    expect(niceTicks(12_000_000)).toMatchObject({
      max: 15_000_000,
      step: 5_000_000,
    });
  });
  it("giá trị đúng bội: 6tr → bước 2tr", () => {
    expect(niceTicks(6_000_000)).toEqual({
      max: 6_000_000,
      step: 2_000_000,
      ticks: [0, 2_000_000, 4_000_000, 6_000_000],
    });
  });
  it("số nhỏ: 70k", () => {
    const r = niceTicks(70_000);
    expect(r.step).toBe(20_000);
    expect(r.max).toBe(80_000);
  });
  it("0 hoặc âm → trục mặc định", () => {
    expect(niceTicks(0).ticks).toEqual([0, 500_000, 1_000_000]);
    expect(niceTicks(-5).max).toBe(1_000_000);
    expect(niceTicks(Number.NaN).max).toBe(1_000_000);
  });
  it("luôn bao được max và có ≤ 5 mốc", () => {
    for (const m of [1, 999, 123_456, 7_654_321, 113_782_207]) {
      const r = niceTicks(m);
      expect(r.max).toBeGreaterThanOrEqual(m);
      expect(r.ticks.length).toBeLessThanOrEqual(6);
      expect(r.ticks.at(-1)).toBe(r.max);
    }
  });
});

describe("formatAxisMoney", () => {
  it.each([
    [0, "0"],
    [500_000, "500k"],
    [50_000, "50k"],
    [5_000_000, "5tr"],
    [1_500_000, "1,5tr"],
    [10_000_000, "10tr"],
    [2_000_000_000, "2tỷ"],
  ])("%d → %s", (n, s) => {
    expect(formatAxisMoney(n)).toBe(s);
  });
});

const xAt = (i: number) => i * 10;
const yAt = (v: number) => 100 - v;

describe("linePath", () => {
  it("nối các điểm", () => {
    expect(linePath([0, 10, 20], xAt, yAt)).toBe(
      "M0.0 100.0 L10.0 90.0 L20.0 80.0",
    );
  });
  it("null ở cuối: đường dừng", () => {
    expect(linePath([0, 10, null, null], xAt, yAt)).toBe(
      "M0.0 100.0 L10.0 90.0",
    );
  });
  it("null ở giữa: ngắt thành 2 đoạn", () => {
    expect(linePath([0, null, 20], xAt, yAt)).toBe("M0.0 100.0 M20.0 80.0");
  });
  it("toàn null → rỗng", () => {
    expect(linePath([null, null], xAt, yAt)).toBe("");
    expect(linePath([], xAt, yAt)).toBe("");
  });
});

describe("areaPath", () => {
  it("khép xuống đáy", () => {
    expect(areaPath([0, 10, null], xAt, yAt, 100)).toBe(
      "M0.0 100.0 L10.0 90.0 L10.0 100.0 L0.0 100.0 Z",
    );
  });
  it("một điểm hoặc rỗng → rỗng", () => {
    expect(areaPath([5, null, null], xAt, yAt, 100)).toBe("");
    expect(areaPath([], xAt, yAt, 100)).toBe("");
  });
});

describe("selectedDots", () => {
  const series = [
    { values: [1, 5], color: "tx3", dashed: true },
    { values: [0, 0], color: "inc" },
    { values: [135_000, 9], color: "exp" },
  ];
  it("vẽ kỳ trước, rồi Chi đặc, Thu rỗng sau cùng", () => {
    expect(selectedDots(series, 0).map((d) => d.kind)).toEqual([
      "prev",
      "solid",
      "hollow",
    ]);
  });
  it("bỏ điểm null", () => {
    expect(selectedDots([{ values: [null], color: "exp" }], 0)).toEqual([]);
  });
});
