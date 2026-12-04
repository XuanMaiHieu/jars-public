import { type ColorPalette, spacing } from "../../tokens";

/** Nút + nổi (FAB) của màn Tháng mobile: cạnh 60px, cách mép phải/dưới 20px (canvas Thang). */
export const FAB_SIZE = 60;
export const FAB_OFFSET = 20;

/** Khoảng thở mặc định giữa nội dung cuối và mép dưới vùng cuộn. */
export const SCROLL_END_GAP = spacing[6];

/** Đệm phải tối thiểu trên web để thanh cuộn overlay (macOS) không lẹm vào viền thẻ. */
export const WEB_SCROLLBAR_GUTTER = spacing[3];

export interface WebScrollPaddingInput {
  padding?: unknown;
  paddingHorizontal?: unknown;
  paddingRight?: unknown;
  paddingEnd?: unknown;
}

let cachedOverlay: boolean | null = null;

/** Kiểm tra trình duyệt hiện tại có dùng overlay scrollbar (không chiếm rãnh layout) không. */
export function detectOverlayScrollbar(measureWidth?: () => number): boolean {
  if (measureWidth) return measureWidth() === 0;
  if (cachedOverlay !== null) return cachedOverlay;
  if (typeof document === "undefined" || !document.body) return false;
  const el = document.createElement("div");
  el.style.cssText =
    "width:80px;height:80px;overflow-y:scroll;scrollbar-width:thin;position:fixed;top:-9999px;visibility:hidden;pointer-events:none";
  document.body.appendChild(el);
  cachedOverlay = el.offsetWidth - el.clientWidth === 0;
  el.remove();
  return cachedOverlay;
}

/**
 * Trả `paddingRight` cần bổ sung trên web nếu dùng overlay scrollbar và vùng cuộn
 * chưa chừa đủ chỗ (`WEB_SCROLLBAR_GUTTER`). Native / classic scrollbar → `undefined`.
 */
export function resolveWebScrollRightPadding(
  style: WebScrollPaddingInput | undefined | null,
  needsOverlayGutter: boolean,
): number | undefined {
  if (!needsOverlayGutter) return undefined;
  const raw =
    style?.paddingRight ??
    style?.paddingEnd ??
    style?.paddingHorizontal ??
    style?.padding;
  if (raw === undefined) return WEB_SCROLLBAR_GUTTER;
  if (
    typeof raw === "number" &&
    Number.isFinite(raw) &&
    raw < WEB_SCROLLBAR_GUTTER
  ) {
    return WEB_SCROLLBAR_GUTTER;
  }
  return undefined;
}

export interface ScrollEndInput {
  /** Vùng cuộn có FAB nằm đè (position absolute) ở góc dưới. */
  fab?: boolean | undefined;
  /**
   * Chiều cao phần tử khác nằm ĐÈ lên đáy vùng cuộn (absolute). Tab bar, tấm bàn phím
   * của form và thanh Lưu của panel nằm TRONG luồng (ngoài vùng cuộn) nên không tính ở đây.
   */
  overlay?: number | undefined;
  /** Khoảng thở; mặc định `SCROLL_END_GAP`. */
  gap?: number | undefined;
}

function nonNegative(n: number | undefined, fallback: number): number {
  return n !== undefined && Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Đệm đáy của nội dung trong vùng cuộn: nội dung cuối luôn nằm hẳn trên mọi thứ đè lên
 * đáy (FAB, thanh nổi) cộng thêm khoảng thở.
 */
export function scrollEndPadding(input: ScrollEndInput = {}): number {
  const gap = nonNegative(input.gap, SCROLL_END_GAP);
  const fab = input.fab ? FAB_OFFSET + FAB_SIZE : 0;
  const overlay = nonNegative(input.overlay, 0);
  return Math.max(fab, overlay) + gap;
}

/** Thuộc tính CSS chỉ có trên web (react-native-web chuyển thẳng xuống DOM). */
export interface WebScrollCss {
  scrollbarWidth: "thin";
  scrollbarColor: string;
  overscrollBehavior: "contain";
}

/**
 * Thanh cuộn chung trên web: mảnh, màu `bd` của palette hiện tại, nền trong suốt;
 * `overscroll-behavior: contain` để cuộn chuột chỉ cuộn cột đang trỏ, không kéo theo trang.
 */
export function webScrollCss(palette: Pick<ColorPalette, "bd">): WebScrollCss {
  return {
    scrollbarWidth: "thin",
    scrollbarColor: `${palette.bd} transparent`,
    overscrollBehavior: "contain",
  };
}
