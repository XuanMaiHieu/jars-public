import fontsManifest from "../assets/fonts/fonts.json";
import type { FontWeight } from "./tokens";

export interface FontEntry {
  id: string;
  name: string;
  style: string;
  tabularNums: boolean;
}

export const FONT_CATALOG: readonly FontEntry[] = fontsManifest.fonts;
export const DEFAULT_FONT_ID: string = fontsManifest.default;

const byId = new Map(FONT_CATALOG.map((f) => [f.id, f]));

export function isFontId(value: unknown): value is string {
  return typeof value === "string" && byId.has(value);
}

export function getFont(id: string): FontEntry | undefined {
  return byId.get(id);
}

/** Id không hợp lệ (vd font đã bị gỡ) → quay về font mặc định. */
export function normalizeFontId(value: unknown): string {
  return isFontId(value) ? value : DEFAULT_FONT_ID;
}

/** Tên font-family đăng ký với expo-font cho một id + độ đậm, vd `nunito-600`. */
export function fontFamilyName(id: string, weight: FontWeight): string {
  return `${id}-${weight}`;
}

/** Đường dẫn TTF tương đối so với `packages/ui/assets`. */
export function fontAssetPath(id: string, weight: FontWeight): string {
  return `fonts/${id}/${weight}.ttf`;
}
