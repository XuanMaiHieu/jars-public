export const DEFAULT_TOAST_OFFSET = 24;
/** Khoảng hở dưới tai thỏ / thanh trạng thái khi toast nổi ở mép trên (mobile). */
export const TOAST_TOP_GAP = 12;
/** Khoảng hở phía trên tab bar khi toast hiện trên mobile (khớp lề ngang 16px). */
export const TOAST_TAB_BAR_GAP = 16;

const TAB_BAR_SEGMENT_ROOT = "(tabs)";
const TAB_BAR_PATHS = new Set([
  "/",
  "/thong-ke",
  "/hu",
  "/dau-tu",
  "/danh-muc",
  "/cai-dat",
]);

export function isTabBarRoute(
  pathname: string,
  firstSegment?: string | undefined,
): boolean {
  return firstSegment === TAB_BAR_SEGMENT_ROOT || TAB_BAR_PATHS.has(pathname);
}

/**
 * Tính khoảng cách từ đáy màn hình tới toast:
 * - Desktop (sidebar, không tab bar): giữ 24px.
 * - Mobile có tab bar: đặt phía trên tab bar (`tabBarHeight + 16`, đã gồm inset đáy).
 * - Mobile màn phụ/modal (không tab bar): `24 + bottomInset` để tránh thanh điều hướng hệ thống.
 */
export function computeToastBottomOffset({
  wide,
  hasTabBar,
  tabBarHeight,
  bottomInset,
}: {
  wide: boolean;
  hasTabBar: boolean;
  tabBarHeight: number;
  bottomInset: number;
}): number {
  const safeBottom = Number.isFinite(bottomInset)
    ? Math.max(0, bottomInset)
    : 0;
  if (wide) {
    return DEFAULT_TOAST_OFFSET;
  }
  if (hasTabBar) {
    const safeBar = Number.isFinite(tabBarHeight)
      ? Math.max(0, tabBarHeight)
      : 0;
    return safeBar + TOAST_TAB_BAR_GAP;
  }
  return DEFAULT_TOAST_OFFSET + safeBottom;
}
