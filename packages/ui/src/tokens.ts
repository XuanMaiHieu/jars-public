/**
 * Design tokens của Jars (nguồn: docs/design/canvas/Main.dc.html, `.t-dark` / `.t-light`).
 * Mọi màu/khoảng cách/bo góc/cỡ chữ trong UI phải lấy từ đây.
 */

export const COLOR_TOKEN_NAMES = [
  "bg",
  "s1",
  "s2",
  "s3",
  "bd",
  "tx",
  "tx2",
  "tx3",
  "acc",
  "accTx",
  "inc",
  "exp",
  "err",
  "ok",
  "warn",
  "grid",
  "gold",
  "cash",
  "silver",
] as const;

export type ColorToken = (typeof COLOR_TOKEN_NAMES)[number];
export type ColorPalette = Record<ColorToken, string>;
export type ResolvedTheme = "dark" | "light";

export const colors: Record<ResolvedTheme, ColorPalette> = {
  dark: {
    bg: "#0D1015",
    s1: "#151920",
    s2: "#1C212A",
    s3: "#252B36",
    bd: "#2A313D",
    tx: "#EEF1F5",
    tx2: "#AEB6C4",
    tx3: "#8C96A8",
    acc: "#F5B83D",
    accTx: "#1A1305",
    inc: "#4BD99A",
    exp: "#FF8E7E",
    err: "#FF6B6B",
    ok: "#4BD99A",
    warn: "#FF9447",
    grid: "#222833",
    gold: "#E9C46A",
    cash: "#67D4F0",
    silver: "#B9C3D3",
  },
  light: {
    bg: "#F4F5F8",
    s1: "#FFFFFF",
    s2: "#EEF0F4",
    s3: "#E3E6EC",
    bd: "#D9DDE5",
    tx: "#141820",
    tx2: "#4B5466",
    tx3: "#5F6878",
    acc: "#95600A",
    accTx: "#FFFFFF",
    inc: "#0B7A4B",
    exp: "#C2392A",
    err: "#C2392A",
    ok: "#0B7A4B",
    warn: "#A65200",
    grid: "#E6E9EF",
    gold: "#A87A12",
    cash: "#0E7FA0",
    silver: "#66758C",
  },
};

/** Thang 4px. */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  14: 56,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  button: 14,
  input: 12,
  dialog: 24,
  segment: 14,
  "segment-item": 10,
  full: 999,
} as const;

/** Lớp nền mờ (scrim) dùng chung cho cả dark và light theme (`TrangThai.dc.html`). */
export const SCRIM = "rgba(5,7,10,0.62)" as const;

/** Màu chữ cố định trên nền `--err` của nút `danger-solid` (`TrangThai.dc.html`). */
export const DANGER_SOLID_TEXT = "#1A0605" as const;

/** Cỡ chữ (px) và line-height. Số tiền dùng `amount`. */
export const typeScale = {
  caption: { size: 11, lineHeight: 16 },
  small: { size: 12, lineHeight: 16 },
  label: { size: 13, lineHeight: 18 },
  body: { size: 14, lineHeight: 20 },
  bodyLg: { size: 16, lineHeight: 24 },
  title: { size: 18, lineHeight: 24 },
  headline: { size: 22, lineHeight: 28 },
  amount: { size: 28, lineHeight: 34 },
  display: { size: 40, lineHeight: 46 },
} as const;

export const FONT_WEIGHTS = [400, 600, 700] as const;
export type FontWeight = (typeof FONT_WEIGHTS)[number];

export const breakpoints = { tablet: 768, desktop: 1024, wide: 1440 } as const;
export const CONTENT_MAX_WIDTH = 1200;

export function getColors(mode: ResolvedTheme): ColorPalette {
  return colors[mode];
}

/** `accTx` → `acc-tx` (tên CSS variable / tên màu Tailwind). */
export function colorTokenToKebab(token: ColorToken): string {
  return token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** Bộ CSS variables `{ "--acc-tx": "#..." }` cho một theme (dùng với NativeWind `vars()`). */
export function themeCssVars(mode: ResolvedTheme): Record<string, string> {
  const palette = colors[mode];
  const out: Record<string, string> = {};
  for (const name of COLOR_TOKEN_NAMES) {
    out[`--${colorTokenToKebab(name)}`] = palette[name];
  }
  return out;
}

/** Map tên màu Tailwind → `var(--token)`, để className dùng chung cho cả 2 theme. */
export function tailwindColorMap(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of COLOR_TOKEN_NAMES) {
    const kebab = colorTokenToKebab(name);
    out[kebab] = `var(--${kebab})`;
  }
  return out;
}
