import { describe, expect, it } from "vitest";
import { mixHex, withAlpha } from "./color-logic";

describe("withAlpha", () => {
  it("đổi hex sang rgba", () => {
    expect(withAlpha("#67D4F0", 0.45)).toBe("rgba(103, 212, 240, 0.45)");
    expect(withAlpha("#000000", 0)).toBe("rgba(0, 0, 0, 0)");
  });
  it("kẹp độ trong suốt và chịu được hex sai", () => {
    expect(withAlpha("#FFFFFF", 2)).toBe("rgba(255, 255, 255, 1)");
    expect(withAlpha("oops", 0.5)).toBe("rgba(0, 0, 0, 0.5)");
  });
});

describe("mixHex", () => {
  it("0 giữ nền, 1 lấy màu trên, 0.5 ở giữa", () => {
    expect(mixHex("#FF0000", "#000000", 0)).toBe("#000000");
    expect(mixHex("#FF0000", "#000000", 1)).toBe("#FF0000");
    expect(mixHex("#FF0000", "#000000", 0.5)).toBe("#800000");
  });
  it("pha 13% lên nền s1 tối", () => {
    expect(mixHex("#67D4F0", "#151920", 0.13)).toMatch(/^#[0-9A-F]{6}$/);
  });
});
