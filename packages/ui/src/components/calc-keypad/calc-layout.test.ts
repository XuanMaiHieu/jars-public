import { describe, expect, it } from "vitest";
import { CALC_KEY_LAYOUT, calcKeyHeight } from "./calc-layout";
import { CALC_OP_SYMBOL, isCalcOp } from "./calc-logic";

describe("CALC_KEY_LAYOUT", () => {
  it("đúng thứ tự 7 8 9 ÷ / 4 5 6 × / 1 2 3 − / 000 0 = +", () => {
    const shown = CALC_KEY_LAYOUT.map((d) =>
      d.kind === "op" ? CALC_OP_SYMBOL[d.key] : d.key,
    );
    expect(shown).toEqual([
      "7",
      "8",
      "9",
      "÷",
      "4",
      "5",
      "6",
      "×",
      "1",
      "2",
      "3",
      "−",
      "000",
      "0",
      "=",
      "+",
    ]);
  });
  it("không còn phím ⌫ trong lưới (⌫ nằm cạnh Lưu)", () => {
    expect(CALC_KEY_LAYOUT).toHaveLength(16);
    expect(CALC_KEY_LAYOUT.some((d) => String(d.key) === "backspace")).toBe(
      false,
    );
  });
  it("phím op đều là phép tính hợp lệ", () => {
    for (const d of CALC_KEY_LAYOUT) {
      if (d.kind === "op") expect(isCalcOp(d.key)).toBe(true);
    }
  });
});

describe("calcKeyHeight", () => {
  it("thấp hơn trên màn thấp", () => {
    expect(calcKeyHeight(600)).toBe(42);
    expect(calcKeyHeight(667)).toBe(42);
    expect(calcKeyHeight(740)).toBe(46);
    expect(calcKeyHeight(844)).toBe(50);
  });
});
