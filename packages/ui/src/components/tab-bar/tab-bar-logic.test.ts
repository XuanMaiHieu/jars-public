import { describe, expect, it } from "vitest";
import { tabBarBottomPadding, tabBarHeight } from "./tab-bar-logic";

describe("tab bar sizing", () => {
  it("is 76px (canvas) without a bottom inset", () => {
    expect(tabBarBottomPadding(0)).toBe(6);
    expect(tabBarHeight(0)).toBe(76);
  });

  it("grows with the system navigation inset so the labels clear it", () => {
    expect(tabBarBottomPadding(24)).toBe(24);
    expect(tabBarHeight(24)).toBe(94);
  });

  it("ignores invalid insets", () => {
    expect(tabBarHeight(Number.NaN)).toBe(76);
  });
});
