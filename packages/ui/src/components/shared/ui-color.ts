import {
  COLOR_TOKEN_NAMES,
  type ColorPalette,
  type ColorToken,
} from "../../tokens";

/** Giá trị màu: tên token (`tx`, `acc`…) hoặc mã màu cố định (`#1A0605`, `transparent`). */
export type UiColor = ColorToken | (string & {});

const TOKENS: ReadonlySet<string> = new Set(COLOR_TOKEN_NAMES);

export function resolveUiColor(palette: ColorPalette, color: UiColor): string {
  return TOKENS.has(color) ? palette[color as ColorToken] : color;
}
