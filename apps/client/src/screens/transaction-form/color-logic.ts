/** Pha màu thuần (không phụ thuộc CSS `color-mix`), dùng cho ô danh mục theo màu danh mục. */

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m?.[1]) return { r: 0, g: 0, b: 0 };
  const n = Number.parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function toHex({ r, g, b }: Rgb): string {
  const h = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

/** `rgba(r, g, b, a)` từ mã hex 6 ký tự. */
export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.round(clamp01(alpha) * 1000) / 1000})`;
}

/** Pha `top` (tỉ lệ `amount` 0..1) lên trên `base`, trả mã hex đặc. */
export function mixHex(top: string, base: string, amount: number): string {
  const t = parseHex(top);
  const b = parseHex(base);
  const a = clamp01(amount);
  return toHex({
    r: t.r * a + b.r * (1 - a),
    g: t.g * a + b.g * (1 - a),
    b: t.b * a + b.b * (1 - a),
  });
}
