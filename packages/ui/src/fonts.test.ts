import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FONT_ID,
  FONT_CATALOG,
  fontAssetPath,
  fontFamilyName,
  getFont,
  normalizeFontId,
} from "./fonts";
import { FONT_WEIGHTS } from "./tokens";

describe("fonts", () => {
  it("lists 21 fonts with Nunito as default", () => {
    expect(FONT_CATALOG).toHaveLength(21);
    expect(DEFAULT_FONT_ID).toBe("nunito");
    expect(getFont("nunito")?.name).toBe("Nunito");
  });

  it("maps every font id + weight to an existing TTF", () => {
    for (const f of FONT_CATALOG) {
      for (const w of FONT_WEIGHTS) {
        const file = resolve(
          import.meta.dirname,
          "../assets",
          fontAssetPath(f.id, w),
        );
        expect(existsSync(file), file).toBe(true);
      }
    }
  });

  it("builds family names and normalizes unknown ids", () => {
    expect(fontFamilyName("be-vietnam-pro", 600)).toBe("be-vietnam-pro-600");
    expect(normalizeFontId("inter")).toBe("inter");
    expect(normalizeFontId("comic-sans")).toBe("nunito");
    expect(normalizeFontId(undefined)).toBe("nunito");
  });
});
