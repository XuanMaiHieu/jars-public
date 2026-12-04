import { formatVnd, type Jar, normalizeCategoryName } from "@jars/core";
import { JAR_DEFAULT_TEMPLATES } from "@jars/ui";
import { EMPTY_FILTERS, filtersToParams } from "../search/search-params";
import { mixHex, withAlpha } from "../transaction-form/color-logic";

export { mixHex, withAlpha };

/** Số tiền không ký hiệu: `1.250.000`, `−185.000`. */
export function vnd(n: number): string {
  return formatVnd(n, { symbol: false });
}

/** Số tiền luôn có dấu: `+1.400.000`, `−45.000`. */
export function signedVnd(n: number): string {
  return formatVnd(n, { sign: "always", symbol: false });
}

/** Cỡ chữ số dư lớn trên thẻ hero / chi tiết theo độ dài chuỗi (tránh cắt "…" trên web). */
export function heroJarAmountSize(text: string, base = 32): number {
  const len = text.length;
  if (len <= 11) return base;
  if (len <= 13) return base - 4;
  if (len <= 15) return base - 8;
  return Math.max(20, base - 10);
}

/** Cỡ chữ số tiền trên thẻ / ô hẹp theo độ dài chuỗi. */
export function cardJarAmountSize(text: string, base = 20): number {
  const len = text.length;
  if (len <= 11) return base;
  if (len <= 13) return base - 2;
  return Math.max(15, base - 4);
}

/**
 * Rút gọn số tiền theo design (`V2Hu.dc.html`):
 * - `0` → `"0"`
 * - `|n| >= 100.000` → `"1,4tr"`, `"4,68tr"`, `"0,9tr"` (tối đa 2 chữ số thập phân)
 * - `0 < |n| < 100.000` → `"45k"`
 */
export function shortVnd(n: number): string {
  if (n === 0) return "0";
  const sign = n < 0 ? "−" : "";
  const abs = Math.abs(n);
  if (abs >= 100_000) {
    const val = Math.round(abs / 10_000) / 100;
    return `${sign}${String(val).replace(".", ",")}tr`;
  }
  return `${sign}${Math.round(abs / 1000)}k`;
}

/** Làm tròn tới 1.000đ. */
export function roundK(n: number): number {
  return Math.round(n / 1000) * 1000;
}

/** Basis points (0..10000) → chuỗi % tiếng Việt (`43%`, `12,5%`). */
export function bpsToPercentText(bps: number): string {
  const pct = Math.round(bps) / 100;
  return `${String(pct).replace(".", ",")}%`;
}

/** Chuỗi % người dùng nhập (`"12,5"`, `"43"`) → basis points `0..10000` (null nếu rỗng/sai). */
export function percentInputToBps(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const pct = Number(cleaned);
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) return null;
  return Math.round(pct * 100);
}

/** `YYYY-MM-DD` → `dd/mm`. */
export function dm(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** `YYYY-MM-DD` → `dd/mm/yyyy`. */
export function toDmy(date: string): string {
  return `${dm(date)}/${date.slice(0, 4)}`;
}

/** `YYYY-MM-DD` → `mm/yyyy`. */
export function formatMonthYear(date: string): string {
  return `${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

/** `dd/mm/yyyy` (hoặc `d/m/yyyy`) → `YYYY-MM-DD`; null nếu sai. */
export function parseDmy(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = Number(m[3]);
  const back = new Date(Date.UTC(y, mo - 1, d));
  if (
    back.getUTCFullYear() !== y ||
    back.getUTCMonth() !== mo - 1 ||
    back.getUTCDate() !== d
  ) {
    return null;
  }
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Cộng `deltaMonths` tháng vào `YYYY-MM-DD` (kẹp cuối tháng nếu tràn ngày). */
export function addMonthsToDate(ymd: string, deltaMonths: number): string {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(5, 7));
  const d = Number(ymd.slice(8, 10));
  const total = y * 12 + (m - 1) + deltaMonths;
  const ny = Math.floor(total / 12);
  const nm = (((total % 12) + 12) % 12) + 1;
  const maxDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const nd = Math.min(d, maxDay);
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}

/** Thêm độ trong suốt cho màu hex `#RRGGBB`. */
export function tint(hex: string, alpha = 0.16): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? `${hex}${a}` : hex;
}

/** Tham số mở `/tim-kiem` lọc theo danh sách danh mục và khoảng ngày. */
export function searchParamsFor(
  categoryIds: readonly string[],
  range: { from: string; to: string } | null,
): Record<string, string> {
  return filtersToParams({
    ...EMPTY_FILTERS,
    type: "expense",
    categoryIds: [...categoryIds],
    ...(range ? { from: range.from, to: range.to } : {}),
  });
}

/** Lấy icon & màu hiển thị của hũ, luôn có fallback hợp lệ. */
export function resolveJarVisual(
  jar: Pick<Jar, "name" | "kind" | "icon" | "color">,
  fallbackColor: string,
): { icon: string; color: string } {
  const key = normalizeCategoryName(jar.name).toLowerCase();
  const tpl = JAR_DEFAULT_TEMPLATES.find(
    (t) => t.name.toLowerCase() === key || t.kind === jar.kind,
  );
  const fallbackIcon =
    jar.kind === "saving"
      ? "potted_plant"
      : jar.kind === "goal"
        ? "flag"
        : "savings";
  return {
    icon: jar.icon ?? tpl?.icon ?? fallbackIcon,
    color: jar.color ?? tpl?.color ?? fallbackColor,
  };
}
