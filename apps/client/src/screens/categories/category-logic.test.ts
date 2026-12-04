import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { type Category, JarsError } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildPatch,
  type CategoryFormValues,
  COLOR_OPTIONS,
  countByType,
  emptyForm,
  ICON_OPTIONS,
  isDirty,
  isKnownIcon,
  lockNote,
  mapSaveError,
  monthStatsByCategory,
  validateName,
  validIcons,
  visibleOfType,
  withCurrent,
} from "./category-logic";

const require = createRequire(import.meta.url);
const glyphMap = JSON.parse(
  readFileSync(
    join(
      dirname(require.resolve("@expo/vector-icons/package.json")),
      "build/vendor/react-native-vector-icons/glyphmaps/MaterialIcons.json",
    ),
    "utf8",
  ),
) as Record<string, number>;

function cat(p: Partial<Category> & Pick<Category, "id" | "type">): Category {
  return {
    name: p.id,
    icon: null,
    color: null,
    sortOrder: 0,
    updatedAt: "2026-11-15T00:00:00+07:00",
    deletedAt: null,
    origin: "web",
    ...p,
  };
}

describe("icon / colour options", () => {
  it("every offered icon exists in the MaterialIcons glyph map", () => {
    const bad = ICON_OPTIONS.filter((n) => !isKnownIcon(n, glyphMap));
    expect(bad).toEqual([]);
    expect(validIcons(ICON_OPTIONS, glyphMap)).toHaveLength(
      ICON_OPTIONS.length,
    );
  });

  it("has no duplicate icons and more than the design palette", () => {
    expect(new Set(ICON_OPTIONS).size).toBe(ICON_OPTIONS.length);
    expect(ICON_OPTIONS.length).toBeGreaterThan(50);
  });

  it("colours are unique 6-digit hex", () => {
    expect(new Set(COLOR_OPTIONS).size).toBe(COLOR_OPTIONS.length);
    for (const c of COLOR_OPTIONS) expect(c).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });

  it("validIcons drops unknown names; isKnownIcon handles snake_case", () => {
    expect(validIcons(["coffee", "not_an_icon_xyz"], glyphMap)).toEqual([
      "coffee",
    ]);
    expect(isKnownIcon("local_gas_station", glyphMap)).toBe(true);
    expect(isKnownIcon("toString", glyphMap)).toBe(false);
  });

  it("withCurrent prepends only a missing value", () => {
    expect(withCurrent(["a", "b"], "b")).toEqual(["a", "b"]);
    expect(withCurrent(["a", "b"], "z")).toEqual(["z", "a", "b"]);
    expect(withCurrent(["a"], null)).toEqual(["a"]);
  });
});

describe("list helpers", () => {
  const list = [
    cat({ id: "a", type: "expense" }),
    cat({ id: "b", type: "expense", deletedAt: "2026-11-01T00:00:00+07:00" }),
    cat({ id: "c", type: "income" }),
    cat({ id: "d", type: "expense" }),
  ];
  it("counts only live categories per type", () => {
    expect(countByType(list)).toEqual({ expense: 2, income: 1 });
  });
  it("visibleOfType hides deleted and keeps order", () => {
    expect(visibleOfType(list, "expense").map((c) => c.id)).toEqual(["a", "d"]);
  });
  it("monthStatsByCategory sums count and VND, skipping deleted", () => {
    const m = monthStatsByCategory([
      { categoryId: "a", amount: 1000, deletedAt: null },
      { categoryId: "a", amount: 2500, deletedAt: null },
      { categoryId: "a", amount: 9, deletedAt: "x" },
      { categoryId: "c", amount: 5, deletedAt: null },
    ]);
    expect(m.get("a")).toEqual({ count: 2, total: 3500 });
    expect(m.get("c")).toEqual({ count: 1, total: 5 });
    expect(m.get("zz")).toBeUndefined();
  });
});

describe("form validation", () => {
  it("rejects empty / whitespace and too long names", () => {
    expect(validateName("   ")).toMatch(/nhập tên/);
    expect(validateName("x".repeat(41))).toMatch(/40/);
    expect(validateName("  Cafe ")).toBeNull();
  });

  it("buildPatch contains only changed fields, normalised", () => {
    const a: CategoryFormValues = {
      name: "Xăng",
      type: "expense",
      icon: "bolt",
      color: "#F6A04D",
    };
    expect(buildPatch(a, { ...a, name: "  Xăng " })).toEqual({});
    expect(isDirty(a, { ...a, name: "  Xăng " })).toBe(false);
    expect(buildPatch(a, { ...a, name: " Xe ", color: "#111111" })).toEqual({
      name: "Xe",
      color: "#111111",
    });
    expect(isDirty(a, { ...a, icon: "home" })).toBe(true);
  });

  it("emptyForm uses the first palette entries and given type", () => {
    const f = emptyForm("income");
    expect(f.type).toBe("income");
    expect(f.name).toBe("");
    expect(f.icon).toBe(ICON_OPTIONS[0]);
    expect(f.color).toBe(COLOR_OPTIONS[0]);
  });
});

describe("mapSaveError", () => {
  it("maps DUPLICATE_NAME to the name field", () => {
    const e = mapSaveError(new JarsError("DUPLICATE_NAME"));
    expect(e.field).toBe("name");
    expect(e.message).toMatch(/cùng tên/);
  });
  it("maps CATEGORY_TYPE_LOCKED to the type field", () => {
    const e = mapSaveError(new JarsError("CATEGORY_TYPE_LOCKED"));
    expect(e.field).toBe("type");
    expect(e.message).toMatch(/đã có giao dịch/);
  });
  it("falls back to a generic message", () => {
    expect(mapSaveError(undefined).field).toBe("form");
    expect(mapSaveError(new JarsError("NOT_FOUND")).message).toBe(
      "Không tìm thấy dữ liệu.",
    );
  });
  it("lockNote with and without count", () => {
    expect(lockNote(178)).toBe("Không đổi được loại vì đã có 178 giao dịch.");
    expect(lockNote(null)).toMatch(/đã có giao dịch/);
  });
});
