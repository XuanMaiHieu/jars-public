import { describe, expect, it } from "vitest";
import { resolveTransitionPreset } from "./page-transition-logic";

describe("resolveTransitionPreset", () => {
  it("disables animation when reducedMotion is enabled", () => {
    for (const variant of [
      "route-push",
      "route-modal",
      "panel",
      "content",
    ] as const) {
      expect(
        resolveTransitionPreset({
          variant,
          platform: "web",
          wide: true,
          reducedMotion: true,
        }),
      ).toEqual({
        animate: false,
        durationMs: 0,
        translateX: 0,
        translateY: 0,
        scaleFrom: 1,
      });
    }
  });

  it("disables route-push and route-modal on native to avoid double Stack animation", () => {
    for (const platform of ["android", "ios"]) {
      expect(
        resolveTransitionPreset({ variant: "route-push", platform }).animate,
      ).toBe(false);
      expect(
        resolveTransitionPreset({ variant: "route-modal", platform }).animate,
      ).toBe(false);
    }
  });

  it("animates route-push on web differently for desktop vs mobile", () => {
    const desktop = resolveTransitionPreset({
      variant: "route-push",
      platform: "web",
      wide: true,
    });
    expect(desktop.animate).toBe(true);
    expect(desktop.translateX).toBe(0);
    expect(desktop.translateY).toBeGreaterThan(0);

    const mobile = resolveTransitionPreset({
      variant: "route-push",
      platform: "web",
      wide: false,
    });
    expect(mobile.animate).toBe(true);
    expect(mobile.translateX).toBeGreaterThan(0);
    expect(mobile.translateY).toBe(0);
  });

  it("animates route-modal on web for desktop and mobile", () => {
    const desktop = resolveTransitionPreset({
      variant: "route-modal",
      platform: "web",
      wide: true,
    });
    expect(desktop.animate).toBe(true);
    expect(desktop.scaleFrom).toBeLessThan(1);

    const mobile = resolveTransitionPreset({
      variant: "route-modal",
      platform: "web",
      wide: false,
    });
    expect(mobile.animate).toBe(true);
    expect(mobile.translateY).toBeGreaterThan(desktop.translateY);
    expect(mobile.scaleFrom).toBe(1);
  });

  it("animates panel and content on both web and native", () => {
    for (const platform of ["web", "android", "ios"]) {
      expect(
        resolveTransitionPreset({ variant: "panel", platform }).animate,
      ).toBe(true);
      expect(
        resolveTransitionPreset({ variant: "content", platform }).animate,
      ).toBe(true);
    }
  });
});
