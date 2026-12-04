import { describe, expect, it } from "vitest";
import {
  JAR_COLOR_OPTIONS,
  JAR_DEFAULT_TEMPLATES,
  JAR_GLYPH_COLOR,
  JAR_GROWTH_COLOR,
} from "./jar-style";

describe("jar-style", () => {
  it("defines 6 default jars with Q3 seed defaults and unique keys", () => {
    expect(JAR_DEFAULT_TEMPLATES).toHaveLength(6);
    expect(new Set(JAR_DEFAULT_TEMPLATES.map((t) => t.key)).size).toBe(6);
    const byKey = new Map(JAR_DEFAULT_TEMPLATES.map((t) => [t.key, t]));
    expect(byKey.get("du_phong")?.defaultSeed).toBe(38_000_000);
    expect(byKey.get("du_phong")?.defaultCategories).toEqual([]);
    expect(byKey.get("suc_khoe")?.defaultSeed).toBe(6_500_000);
    expect(byKey.get("qua_le")?.defaultSeed).toBe(8_000_000);
    expect(byKey.get("thiet_yeu")?.defaultSeed).toBe(6_000_000);
    expect(byKey.get("huong_thu")?.defaultSeed).toBe(3_000_000);
    expect(byKey.get("thiet_yeu")?.defaultCategories).toEqual(
      expect.arrayContaining(["Sửa chữa", "Đột xuất", "Xe cộ", "Giáo dục"]),
    );
    expect(byKey.get("thiet_yeu")?.defaultCategories.at(-1)).toBe("In credit");
    expect(byKey.get("tang_truong")?.kind).toBe("saving");
    expect(byKey.get("tang_truong")?.color).toBe(JAR_GROWTH_COLOR);
  });

  it("exports unique hex color options and dark glyph color", () => {
    expect(JAR_GLYPH_COLOR).toMatch(/^#[0-9A-F]{6}$/);
    expect(new Set(JAR_COLOR_OPTIONS).size).toBe(JAR_COLOR_OPTIONS.length);
    for (const c of JAR_COLOR_OPTIONS) {
      expect(c).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
});
