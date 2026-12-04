import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FONT_CATALOG, FONT_WEIGHTS, fontAssetPath } from "@jars/ui";
import { describe, expect, it } from "vitest";

// font-sources.ts dùng `require("*.ttf")` (chỉ Metro hiểu) nên test đọc nguồn dạng text.
const here = dirname(fileURLToPath(import.meta.url));
const sourceFile = resolve(here, "font-sources.ts");
const source = readFileSync(sourceFile, "utf8");
const requires = [...source.matchAll(/require\("([^"]+\.ttf)"\)/g)].map(
  (m) => m[1] as string,
);

describe("font-sources map", () => {
  it("requires exactly one TTF per font id and weight", () => {
    expect(requires).toHaveLength(FONT_CATALOG.length * FONT_WEIGHTS.length);
    expect(new Set(requires).size).toBe(requires.length);
  });

  it("points every font id + weight at the file named by @jars/ui", () => {
    const assetsDir = resolve(here, "../../../../packages/ui/assets");
    for (const f of FONT_CATALOG) {
      for (const w of FONT_WEIGHTS) {
        const expected = resolve(assetsDir, fontAssetPath(f.id, w));
        const found = requires.map((r) => resolve(here, r));
        expect(found, `${f.id}/${w}`).toContain(expected);
        expect(existsSync(expected), expected).toBe(true);
      }
    }
  });
});
