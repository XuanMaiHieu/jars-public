import { FONT_CATALOG } from "@jars/ui";
import { describe, expect, it } from "vitest";
import {
  desktopQuickFonts,
  FONT_PREVIEW_TEXT,
  fontStyleLabel,
} from "./settings-logic";

describe("settings-logic", () => {
  it("uses the expected Vietnamese preview sentence", () => {
    expect(FONT_PREVIEW_TEXT).toBe("Số dư 1.234.567 ₫ — Tiếng Việt");
  });

  it("maps font tags in Vietnamese", () => {
    const nunito = FONT_CATALOG.find((f) => f.id === "nunito");
    const merriweather = FONT_CATALOG.find((f) => f.id === "merriweather");
    const mono = FONT_CATALOG.find((f) => f.id === "jetbrains-mono");
    const lexend = FONT_CATALOG.find((f) => f.id === "lexend");
    const inter = FONT_CATALOG.find((f) => f.id === "inter");
    expect(nunito && fontStyleLabel(nunito)).toBe("Mặc định");
    expect(merriweather && fontStyleLabel(merriweather)).toBe("Có chân");
    expect(mono && fontStyleLabel(mono)).toBe("Đơn cách");
    expect(lexend && fontStyleLabel(lexend)).toBe("Dễ đọc");
    expect(inter && fontStyleLabel(inter)).toBe("");
  });

  it("returns 8 quick fonts and ensures active font is always included", () => {
    const withDefault = desktopQuickFonts(FONT_CATALOG, "nunito");
    expect(withDefault).toHaveLength(8);
    expect(withDefault.some((f) => f.id === "nunito")).toBe(true);

    const withLateFont = desktopQuickFonts(FONT_CATALOG, "jetbrains-mono");
    expect(withLateFont).toHaveLength(8);
    expect(withLateFont.some((f) => f.id === "jetbrains-mono")).toBe(true);
  });
});
