import type { ColorPalette } from "../../tokens";

export const SKELETON_MIN_OPACITY = 0.45;
export const SKELETON_MAX_OPACITY = 1;
export const SKELETON_CYCLE_MS = 900;
export const SKELETON_REDUCED_MOTION_OPACITY = 0.78;

export type SkeletonTone = "s1" | "s2" | "s3";

/** Trả mã màu token nền của khối skeleton theo bảng màu hiện tại. */
export function resolveSkeletonColor(
  palette: ColorPalette,
  tone: SkeletonTone = "s3",
): string {
  return palette[tone];
}
