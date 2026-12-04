/**
 * Logo Jars "Dòng tích lũy" (chủ app chọn 18/11/2026, `docs/design/brand/README.md`):
 * hũ có nắp, mực nước dạng sóng và một giọt vàng kim đang rơi xuống — tiền được tích lũy dần.
 *
 * Đây là nguồn duy nhất của hình và màu logo: component `JarsLogo` vẽ từ đây và các file
 * `apps/client/public/favicon.svg`… được sinh từ `logoSvg()` (có test chặn lệch).
 * Màu logo là màu thương hiệu, không đổi theo theme sáng/tối.
 */

/** Màu thương hiệu (họ Thủy/Kim/Thổ theo yêu cầu phong thủy của chủ app). */
export const BRAND_COLORS = {
  /** Nền navy. */
  navy: "#0F2D52",
  /** Nét hũ và nắp, trắng bạc. */
  silver: "#E8EEF5",
  /** Mực nước trong hũ. */
  water: "#AFC5DC",
  /** Giọt vàng kim trầm (giảm độ rực so với accent `#F5B83D` để không ngả cam). */
  gold: "#D9A94A",
  /**
   * Dải chéo "DEV" — chỉ ở bản dev. Xanh dương họ **Thủy** (dụng thần của chủ app, cùng họ
   * nền navy; tránh Hỏa/Mộc: đỏ, cam, tím, xanh lá, xanh ngọc). Không dùng trắng bạc (Kim)
   * vì trùng nét hũ, nhìn như một phần logo. Chữ navy, tương phản 5.1:1.
   */
  devRibbon: "#4FA3E8",
  devRibbonText: "#0F2D52",
} as const;

/** Toạ độ trên khung 512×512. */
export const LOGO_VIEWBOX = 512;
/** Bo góc nền khi icon tự vẽ khung (favicon, sidebar). */
export const LOGO_CORNER_RADIUS = 112;

export const LOGO_PATHS = {
  /** Vùng trong lòng hũ — cắt mực nước để sóng không tràn ra ngoài nét hũ. */
  waterClip: "M195 207h122v116q0 42-42 42h-38q-42 0-42-42z",
  water: "M195 329q16-9 31 0t30 0 30 0 31 0v50H195z",
  drop: "M256 221c-14 21-29 37-29 53a29 29 0 0 0 58 0c0-16-15-32-29-53z",
  /** Nắp (đoạn ngang) + thân hũ, vẽ bằng nét. */
  jar: "M172 172h168M181 207v116q0 56 56 56h38q56 0 56-56V207",
} as const;

export const LOGO_JAR_STROKE_WIDTH = 28;

/**
 * Dải chéo góc trên phải (khung 512): cạnh trong (216,0)→(512,296), cạnh ngoài
 * (366,0)→(512,146), cắt theo nền bo góc. Đường giữa dải (291,0)→(512,221), trung điểm
 * (401.5,110.5) = tâm chữ. Chữ xoay 45° quanh tâm; căn dọc bằng đường chân chữ
 * `baselineY` (= tâm + 0.35·cỡ chữ) chứ không dùng `dominant-baseline` — sips/iOS bỏ qua
 * thuộc tính đó nên chữ bị lệch khỏi dải.
 */
export const DEV_RIBBON = {
  path: "M216 0h150l146 146v150z",
  text: "DEV",
  textX: 401.5,
  textY: 110.5,
  baselineY: 110.5 + 84 * 0.35,
  fontSize: 84,
  rotate: 45,
} as const;

export type LogoRibbon = "dev";

export interface LogoSvgOptions {
  /**
   * `rounded` = nền bo góc (favicon, ảnh hiển thị trong app).
   * `square` = nền phủ kín, không bo góc — cho apple-touch-icon và icon maskable,
   * nơi hệ điều hành tự cắt theo hình của nó.
   */
  shape?: "rounded" | "square";
  /** Tiền tố id cho `clipPath`, để nhúng nhiều logo trên cùng một trang không trùng id. */
  idPrefix?: string;
  /** `dev` = thêm dải chéo "DEV" (bản dev). */
  ribbon?: LogoRibbon | undefined;
}

/** SVG hoàn chỉnh của logo (chuỗi), dùng để sinh file tĩnh trong `apps/client/public`. */
export function logoSvg(options: LogoSvgOptions = {}): string {
  const { shape = "rounded", idPrefix = "jars-logo", ribbon } = options;
  const clipId = `${idPrefix}-water`;
  const frameId = `${idPrefix}-frame`;
  const rx = shape === "rounded" ? ` rx="${LOGO_CORNER_RADIUS}"` : "";
  const ribbonSvg =
    ribbon === "dev"
      ? [
          `<clipPath id="${frameId}"><rect width="${LOGO_VIEWBOX}" height="${LOGO_VIEWBOX}"${rx}/></clipPath>`,
          `<g clip-path="url(#${frameId})"><path d="${DEV_RIBBON.path}" fill="${BRAND_COLORS.devRibbon}"/>`,
          `<g transform="rotate(${DEV_RIBBON.rotate} ${DEV_RIBBON.textX} ${DEV_RIBBON.textY})"><text x="${DEV_RIBBON.textX}" y="${DEV_RIBBON.baselineY}" fill="${BRAND_COLORS.devRibbonText}" font-family="Arial, Helvetica, sans-serif" font-size="${DEV_RIBBON.fontSize}" font-weight="bold" text-anchor="middle">${DEV_RIBBON.text}</text></g></g>`,
        ].join("")
      : "";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO_VIEWBOX} ${LOGO_VIEWBOX}">`,
    "<title>Jars</title>",
    `<defs><clipPath id="${clipId}"><path d="${LOGO_PATHS.waterClip}"/></clipPath></defs>`,
    `<rect width="${LOGO_VIEWBOX}" height="${LOGO_VIEWBOX}"${rx} fill="${BRAND_COLORS.navy}"/>`,
    `<path d="${LOGO_PATHS.water}" fill="${BRAND_COLORS.water}" clip-path="url(#${clipId})"/>`,
    `<path d="${LOGO_PATHS.drop}" fill="${BRAND_COLORS.gold}"/>`,
    `<path d="${LOGO_PATHS.jar}" fill="none" stroke="${BRAND_COLORS.silver}" stroke-width="${LOGO_JAR_STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/>`,
    ribbonSvg,
    "</svg>",
  ].join("");
}
