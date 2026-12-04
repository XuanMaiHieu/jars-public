import { categoryStyle } from "../../category-style";
import { toMaterialIconName } from "../../icons";
import { getColors, type ResolvedTheme } from "../../tokens";

export type CategoryIconSize = "xs" | "sm" | "md" | "lg";

export interface CategoryIconDimensions {
  box: number;
  radius: number;
  glyph: number;
}

/** Kích thước chuẩn theo `ThemGiaoDich.dc.html` (xs, ô lưới danh mục), `TrangThai.dc.html` (sm), `Main.dc.html` (md), `SuaDanhMuc.dc.html` (lg). */
export const CATEGORY_ICON_DIMENSIONS: Record<
  CategoryIconSize,
  CategoryIconDimensions
> = {
  xs: { box: 34, radius: 11, glyph: 20 },
  sm: { box: 40, radius: 13, glyph: 20 },
  md: { box: 44, radius: 14, glyph: 22 },
  lg: { box: 56, radius: 18, glyph: 30 },
};

export const DEFAULT_CATEGORY_ICON = "category";

export function resolveCategoryIconName(
  icon: string | null | undefined,
): string {
  const trimmed = icon?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : DEFAULT_CATEGORY_ICON;
}

export function resolveCategoryMaterialName(
  icon: string | null | undefined,
): string {
  return toMaterialIconName(resolveCategoryIconName(icon));
}

export function resolveCategoryGlyphColor(
  hasCustomColor: boolean,
  theme: ResolvedTheme,
): string {
  return hasCustomColor ? categoryStyle.glyphColor : getColors(theme).tx2;
}
