import { describe, expect, it } from "vitest";
import {
  AMOUNT_INVALID_SIZE,
  AMOUNT_SIZE_MIN,
  amountFontSize,
} from "./amount-size";

describe("amountFontSize", () => {
  it("giữ 52 tới 9 ký tự", () => {
    expect(amountFontSize(2)).toBe(52); // "+0"
    expect(amountFontSize(9)).toBe(52); // "−999.999"
  });
  it("giảm dần theo mốc 44 / 36 / 30", () => {
    expect(amountFontSize(10)).toBe(44);
    expect(amountFontSize(12)).toBe(44); // "−13.083.000" = 11
    expect(amountFontSize(13)).toBe(36);
    expect(amountFontSize(14)).toBe(36);
    expect(amountFontSize(15)).toBe(AMOUNT_SIZE_MIN);
    expect(amountFontSize(16)).toBe(30); // "−999.999.999.999"
  });
  it("cỡ chữ không bao giờ tăng khi chuỗi dài hơn", () => {
    let prev = Number.POSITIVE_INFINITY;
    for (let n = 1; n <= 20; n++) {
      const s = amountFontSize(n);
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
  });
  it("cỡ của dòng 'Không hợp lệ' nhỏ hơn cỡ nhỏ nhất của số", () => {
    expect(AMOUNT_INVALID_SIZE).toBeLessThan(AMOUNT_SIZE_MIN);
  });
});
