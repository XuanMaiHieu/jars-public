import { describe, expect, it } from "vitest";
import { categoryStyle } from "../../category-style";
import { getColors } from "../../tokens";
import {
  CATEGORY_ICON_DIMENSIONS,
  DEFAULT_CATEGORY_ICON,
  resolveCategoryGlyphColor,
  resolveCategoryIconName,
  resolveCategoryMaterialName,
} from "./category-icon-sizes";

describe("category-icon-sizes", () => {
  it("defines xs, sm, md, lg dimensions matching the canvas specs", () => {
    expect(CATEGORY_ICON_DIMENSIONS.xs).toEqual({
      box: 34,
      radius: 11,
      glyph: 20,
    });
    expect(CATEGORY_ICON_DIMENSIONS.sm).toEqual({
      box: 40,
      radius: 13,
      glyph: 20,
    });
    expect(CATEGORY_ICON_DIMENSIONS.md).toEqual({
      box: 44,
      radius: 14,
      glyph: 22,
    });
    expect(CATEGORY_ICON_DIMENSIONS.lg).toEqual({
      box: 56,
      radius: 18,
      glyph: 30,
    });
  });

  it("falls back to default icon name and converts to MaterialIcons kebab-case", () => {
    expect(resolveCategoryIconName(undefined)).toBe(DEFAULT_CATEGORY_ICON);
    expect(resolveCategoryIconName("  ")).toBe(DEFAULT_CATEGORY_ICON);
    expect(resolveCategoryMaterialName("local_gas_station")).toBe(
      "local-gas-station",
    );
    expect(resolveCategoryMaterialName(null)).toBe("category");
  });

  it("uses #14171D glyph color when bubble has category color", () => {
    expect(resolveCategoryGlyphColor(true, "dark")).toBe(
      categoryStyle.glyphColor,
    );
    expect(resolveCategoryGlyphColor(true, "light")).toBe("#14171D");
    expect(resolveCategoryGlyphColor(false, "dark")).toBe(
      getColors("dark").tx2,
    );
  });
});
