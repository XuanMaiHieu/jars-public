import { describe, expect, it } from "vitest";
import { balanceFontSize, statFontSize } from "./summary-fit";

describe("statFontSize", () => {
  it("giữ cỡ gốc 17 với số ngắn", () => {
    expect(statFontSize("+8.829".length)).toBe(17);
    expect(statFontSize("−8.829.667".length)).toBe(17); // 10
  });
  it("giảm khi số dài (ca bị cắt '+147.220....')", () => {
    expect(statFontSize("+147.220.924".length)).toBe(15); // 12
    expect(statFontSize("+1.147.220.924".length)).toBe(13); // 14
    expect(statFontSize("+11.147.220.924".length)).toBe(11); // 15
  });
  it("không tăng khi dài hơn", () => {
    let prev = Number.POSITIVE_INFINITY;
    for (let n = 1; n <= 25; n++) {
      const s = statFontSize(n);
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
  });
});

describe("balanceFontSize", () => {
  it("giữ cỡ gốc 34 tới 14 ký tự", () => {
    expect(balanceFontSize("+138.391.257 ₫".length)).toBe(34);
  });
  it("giảm dần khi dài", () => {
    expect(balanceFontSize(16)).toBe(30);
    expect(balanceFontSize(18)).toBe(26);
    expect(balanceFontSize(19)).toBe(22);
    expect(balanceFontSize(30)).toBe(22);
  });
});
