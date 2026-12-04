import { describe, expect, it } from "vitest";
import {
  computeToastBottomOffset,
  DEFAULT_TOAST_OFFSET,
  isTabBarRoute,
  TOAST_TAB_BAR_GAP,
} from "./toast-offset";

describe("isTabBarRoute", () => {
  it("recognizes tab routes by segment or pathname", () => {
    expect(isTabBarRoute("/", "(tabs)")).toBe(true);
    expect(isTabBarRoute("/danh-muc", "(tabs)")).toBe(true);
    expect(isTabBarRoute("/dau-tu", undefined)).toBe(true);
    expect(isTabBarRoute("/cai-dat", undefined)).toBe(true);
    expect(isTabBarRoute("/giao-dich/new", "giao-dich")).toBe(false);
    expect(isTabBarRoute("/danh-muc/new", "danh-muc")).toBe(false);
    expect(isTabBarRoute("/dau-tu/ghi", "dau-tu")).toBe(false);
  });
});

describe("computeToastBottomOffset", () => {
  it("keeps 24px on desktop regardless of route or inset", () => {
    expect(
      computeToastBottomOffset({
        wide: true,
        hasTabBar: false,
        tabBarHeight: 76,
        bottomInset: 0,
      }),
    ).toBe(DEFAULT_TOAST_OFFSET);
  });

  it("places toast above tab bar on mobile tab routes", () => {
    expect(
      computeToastBottomOffset({
        wide: false,
        hasTabBar: true,
        tabBarHeight: 76,
        bottomInset: 0,
      }),
    ).toBe(76 + TOAST_TAB_BAR_GAP);

    expect(
      computeToastBottomOffset({
        wide: false,
        hasTabBar: true,
        tabBarHeight: 118,
        bottomInset: 48,
      }),
    ).toBe(118 + TOAST_TAB_BAR_GAP);
  });

  it("clears system bottom inset on non-tab mobile routes", () => {
    expect(
      computeToastBottomOffset({
        wide: false,
        hasTabBar: false,
        tabBarHeight: 76,
        bottomInset: 0,
      }),
    ).toBe(DEFAULT_TOAST_OFFSET);

    expect(
      computeToastBottomOffset({
        wide: false,
        hasTabBar: false,
        tabBarHeight: 118,
        bottomInset: 34,
      }),
    ).toBe(DEFAULT_TOAST_OFFSET + 34);
  });

  it("sanitizes negative or non-finite values", () => {
    expect(
      computeToastBottomOffset({
        wide: false,
        hasTabBar: false,
        tabBarHeight: Number.NaN,
        bottomInset: Number.NaN,
      }),
    ).toBe(DEFAULT_TOAST_OFFSET);
  });
});
