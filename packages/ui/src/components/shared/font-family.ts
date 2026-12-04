import type { FontWeight } from "../../tokens";

/**
 * Tên font-family (chuỗi cố định) hoặc hàm nhận độ đậm trả về font-family
 * (khớp với `useFont().familyFor` trong `apps/client`).
 */
export type FontFamilyProp = string | ((weight: FontWeight) => string);

/**
 * Giải quyết font-family cho một độ đậm: ưu tiên prop, rồi font của context.
 * Không có cả hai (hoặc context trả `undefined`) → `undefined` = font hệ thống.
 */
export function resolveFontFamily(
  propFont: FontFamilyProp | undefined,
  contextFont: ((weight: FontWeight) => string | undefined) | undefined,
  weight: FontWeight,
): string | undefined {
  if (typeof propFont === "function") return propFont(weight);
  if (typeof propFont === "string" && propFont.length > 0) return propFont;
  return contextFont?.(weight);
}
