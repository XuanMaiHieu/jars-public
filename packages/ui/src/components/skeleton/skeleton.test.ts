import { describe, expect, it } from "vitest";
import { colors } from "../../tokens";
import {
  resolveSkeletonColor,
  SKELETON_CYCLE_MS,
  SKELETON_MAX_OPACITY,
  SKELETON_MIN_OPACITY,
  SKELETON_REDUCED_MOTION_OPACITY,
} from "./skeleton-logic";

describe("skeleton-logic", () => {
  it("resolves palette tokens for s1, s2, s3 in dark and light themes", () => {
    expect(resolveSkeletonColor(colors.dark)).toBe(colors.dark.s3);
    expect(resolveSkeletonColor(colors.dark, "s1")).toBe(colors.dark.s1);
    expect(resolveSkeletonColor(colors.dark, "s2")).toBe(colors.dark.s2);
    expect(resolveSkeletonColor(colors.light, "s1")).toBe(colors.light.s1);
    expect(resolveSkeletonColor(colors.light, "s2")).toBe(colors.light.s2);
    expect(resolveSkeletonColor(colors.light, "s3")).toBe(colors.light.s3);
  });

  it("keeps pulse bounds within valid opacity range", () => {
    expect(SKELETON_MIN_OPACITY).toBeGreaterThan(0);
    expect(SKELETON_MIN_OPACITY).toBeLessThan(SKELETON_MAX_OPACITY);
    expect(SKELETON_MAX_OPACITY).toBeLessThanOrEqual(1);
    expect(SKELETON_REDUCED_MOTION_OPACITY).toBeGreaterThan(
      SKELETON_MIN_OPACITY,
    );
    expect(SKELETON_REDUCED_MOTION_OPACITY).toBeLessThan(SKELETON_MAX_OPACITY);
    expect(SKELETON_CYCLE_MS).toBeGreaterThan(0);
  });
});
