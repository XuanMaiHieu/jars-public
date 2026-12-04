import { dim } from "../shared/metrics";

export interface NavEntry {
  key: string;
  label: string;
  /** Material Symbols snake_case. */
  icon: string;
  badgeDot?: boolean | undefined;
  badgeLabel?: string | undefined;
}

/** Đệm đáy tối thiểu của canvas (6px) khi máy không có thanh điều hướng/gesture. */
export const TAB_BAR_MIN_BOTTOM_PADDING = 6;

/** Phần đệm đáy thực tế: vùng an toàn của máy, nhưng không dưới mức tối thiểu của design. */
export function tabBarBottomPadding(bottomInset: number): number {
  return Math.max(
    TAB_BAR_MIN_BOTTOM_PADDING,
    Number.isFinite(bottomInset) ? bottomInset : 0,
  );
}

/** Tổng chiều cao tab bar = phần nội dung 70px + đệm đáy (design: 76 khi inset ≤ 6). */
export function tabBarHeight(bottomInset: number): number {
  return dim.tabBarBase + tabBarBottomPadding(bottomInset);
}
