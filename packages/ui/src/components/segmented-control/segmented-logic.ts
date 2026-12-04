import type { ColorPalette } from "../../tokens";

export type SegmentTone = "default" | "accent" | "expense" | "income";

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
  /** Màu chữ khi lựa chọn này đang được chọn (vd Chi → expense, Thu → income). */
  tone?: SegmentTone | undefined;
  disabled?: boolean | undefined;
}

/** Màu chữ của một lựa chọn trong SegmentedControl. */
export function getSegmentTextColor(
  selected: boolean,
  disabled: boolean,
  palette: ColorPalette,
  tone: SegmentTone = "default",
): string {
  if (selected) {
    switch (tone) {
      case "accent":
        return palette.acc;
      case "expense":
        return palette.exp;
      case "income":
        return palette.inc;
      case "default":
        return palette.tx;
    }
  }
  return disabled ? palette.tx3 : palette.tx2;
}

/** Màu nền ô lựa chọn (nổi lên surface-1 khi đang chọn). */
export function getSegmentBackground(
  selected: boolean,
  palette: ColorPalette,
): string {
  return selected ? palette.s1 : "transparent";
}
