import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { toMaterialIconName } from "@jars/ui";
import { describe, expect, it } from "vitest";
import { JAR_ICONS } from "./jar-icons";

const require = createRequire(import.meta.url);
const glyphMapPath = require.resolve(
  "@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialIcons.json",
);
const materialGlyphMap = JSON.parse(
  readFileSync(glyphMapPath, "utf8"),
) as Record<string, number>;

describe("JAR_ICONS", () => {
  it("giữ nguyên 12 biểu tượng cũ đứng đầu đúng thứ tự", () => {
    expect(JAR_ICONS.slice(0, 12)).toEqual([
      "home",
      "celebration",
      "favorite",
      "redeem",
      "umbrella",
      "potted_plant",
      "savings",
      "shopping_bag",
      "flight",
      "directions_car",
      "school",
      "watch",
    ]);
  });

  it("có khoảng 36 biểu tượng và không trùng lặp trước/sau khi map", () => {
    expect(JAR_ICONS.length).toBe(36);
    expect(new Set(JAR_ICONS).size).toBe(JAR_ICONS.length);
    const mapped = JAR_ICONS.map(toMaterialIconName);
    expect(new Set(mapped).size).toBe(JAR_ICONS.length);
  });

  it("mọi phần tử sau toMaterialIconName đều tồn tại trong MaterialIcons.json", () => {
    for (const icon of JAR_ICONS) {
      const materialName = toMaterialIconName(icon);
      expect(
        Object.hasOwn(materialGlyphMap, materialName),
        `Icon "${icon}" -> "${materialName}" không có trong MaterialIcons.json`,
      ).toBe(true);
    }
  });
});
