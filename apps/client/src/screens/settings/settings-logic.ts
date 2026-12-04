import { DEFAULT_FONT_ID, type FontEntry } from "@jars/ui";

export const FONT_PREVIEW_TEXT = "Số dư 1.234.567 ₫ — Tiếng Việt";

export function fontStyleLabel(entry: FontEntry): string {
  if (entry.id === DEFAULT_FONT_ID) return "Mặc định";
  if (entry.id === "lexend") return "Dễ đọc";
  switch (entry.style) {
    case "rounded":
      return "Tròn";
    case "serif":
      return "Có chân";
    case "mono":
      return "Đơn cách";
    case "geometric":
      return "Hình học";
    case "display":
      return "Nổi bật";
    default:
      return "";
  }
}

/**
 * 8 font gợi ý cho lưới nhanh trên desktop: luôn chứa font đang chọn để
 * viền đánh dấu hiện rõ ngay cả khi font đó nằm ngoài top 8.
 */
export function desktopQuickFonts(
  catalog: readonly FontEntry[],
  activeId: string,
  count = 8,
): readonly FontEntry[] {
  const head = catalog.slice(0, count);
  if (head.some((f) => f.id === activeId)) return head;
  const active = catalog.find((f) => f.id === activeId);
  if (!active || head.length === 0) return head;
  return [...head.slice(0, count - 1), active];
}
