import { describe, expect, it } from "vitest";
import {
  BRAND_COLORS,
  DEV_RIBBON,
  LOGO_CORNER_RADIUS,
  LOGO_PATHS,
  logoSvg,
} from "./brand";

describe("brand", () => {
  it("màu thương hiệu là hex 6 chữ số, giọt vàng trầm khác accent của app", () => {
    for (const v of Object.values(BRAND_COLORS))
      expect(v).toMatch(/^#[0-9A-F]{6}$/);
    expect(BRAND_COLORS.gold).toBe("#D9A94A");
    expect(BRAND_COLORS.gold).not.toBe("#F5B83D");
  });

  it("logoSvg mặc định bo góc và chứa đủ 4 phần của logo theo đúng màu", () => {
    const svg = logoSvg();
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(
      true,
    );
    expect(svg).toContain(`rx="${LOGO_CORNER_RADIUS}"`);
    expect(svg).toContain(`d="${LOGO_PATHS.waterClip}"`);
    expect(svg).toContain(
      `d="${LOGO_PATHS.water}" fill="${BRAND_COLORS.water}"`,
    );
    expect(svg).toContain(`d="${LOGO_PATHS.drop}" fill="${BRAND_COLORS.gold}"`);
    expect(svg).toContain(`stroke="${BRAND_COLORS.silver}"`);
    expect(svg).toContain(`fill="${BRAND_COLORS.navy}"`);
  });

  it("shape square bỏ bo góc (cho icon mà hệ điều hành tự cắt)", () => {
    const svg = logoSvg({ shape: "square" });
    expect(svg).not.toContain(" rx=");
    expect(svg).toContain('<rect width="512" height="512" fill=');
  });

  it("idPrefix đổi id của clipPath và chỗ tham chiếu tới nó", () => {
    const svg = logoSvg({ idPrefix: "a1" });
    expect(svg).toContain('<clipPath id="a1-water">');
    expect(svg).toContain('clip-path="url(#a1-water)"');
    expect(svg).not.toContain("jars-logo-water");
  });

  it("ribbon dev thêm dải chéo + chữ DEV, cắt theo khung; mặc định không có", () => {
    expect(logoSvg()).not.toContain("DEV");
    const svg = logoSvg({ ribbon: "dev" });
    expect(svg).toContain(`fill="${BRAND_COLORS.devRibbon}"`);
    expect(svg).toContain(">DEV</text>");
    expect(svg).toContain('clip-path="url(#jars-logo-frame)"');
    expect(svg).toContain(`rx="${LOGO_CORNER_RADIUS}"/></clipPath>`);
    // Dải nằm sau cùng (đè lên hũ) và trước thẻ đóng.
    expect(svg.indexOf(">DEV<")).toBeGreaterThan(svg.indexOf(LOGO_PATHS.jar));
    expect(svg.endsWith("</svg>")).toBe(true);
  });

  it("chữ DEV căn đúng tâm dải: tâm nằm trên đường giữa, không dùng dominant-baseline", () => {
    // Đường giữa dải đi qua (291,0) và (512,221): y = x − 291.
    expect(DEV_RIBBON.textY).toBeCloseTo(DEV_RIBBON.textX - 291, 5);
    // Tâm là trung điểm phần dải nhìn thấy (từ mép trên tới mép phải).
    expect(DEV_RIBBON.textX).toBeCloseTo((291 + 512) / 2, 5);
    const svg = logoSvg({ ribbon: "dev" });
    expect(svg).not.toContain("dominant-baseline");
    expect(svg).toContain(`rotate(45 ${DEV_RIBBON.textX} ${DEV_RIBBON.textY})`);
    expect(svg).toContain(`y="${DEV_RIBBON.baselineY}"`);
  });
});
