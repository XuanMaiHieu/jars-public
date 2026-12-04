import { describe, expect, it } from "vitest";
import {
  applyCategory,
  buildDrawerView,
  type DrawerCategory,
  drawerHint,
  sortByUsage,
} from "./category-logic";
import { initialFormState } from "./form-logic";

function cat(
  id: string,
  name: string,
  type: "expense" | "income",
  sortOrder: number,
): DrawerCategory {
  return { id, name, type, icon: null, color: null, sortOrder };
}

const cats: DrawerCategory[] = [
  cat("a", "Xăng", "expense", 0),
  cat("b", "Cafe", "expense", 1),
  cat("c", "Đồ uống", "expense", 2),
  cat("d", "Ăn sáng", "expense", 3),
  cat("e", "Lương IT", "income", 0),
  cat("f", "Thưởng", "income", 1),
];

describe("sortByUsage", () => {
  it("dùng nhiều nhất xếp trước, bằng nhau theo sortOrder", () => {
    const usage = new Map([
      ["c", 30],
      ["b", 5],
      ["d", 5],
    ]);
    expect(sortByUsage(cats.slice(0, 4), usage).map((c) => c.id)).toEqual([
      "c",
      "b",
      "d",
      "a",
    ]);
  });
  it("thiếu usage thì giữ thứ tự sortOrder và không đổi mảng gốc", () => {
    const shuffled = [cats[2], cats[0], cats[1]].filter(
      (c): c is DrawerCategory => c !== undefined,
    );
    expect(sortByUsage(shuffled, undefined).map((c) => c.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(shuffled.map((c) => c.id)).toEqual(["c", "a", "b"]);
  });
});

describe("buildDrawerView", () => {
  const usage = new Map([["d", 9]]);
  it("đếm theo loại và chỉ lấy danh mục của tab", () => {
    const v = buildDrawerView(cats, usage, "expense", "");
    expect(v.expenseCount).toBe(4);
    expect(v.incomeCount).toBe(2);
    expect(v.shown.map((c) => c.id)).toEqual(["d", "a", "b", "c"]);
    expect(v.hint).toBe("Dùng nhiều nhất trước");
    expect(buildDrawerView(cats, usage, "income", "").shown).toHaveLength(2);
  });
  it("tìm không phân biệt dấu và hoa thường (đ → d)", () => {
    expect(
      buildDrawerView(cats, usage, "expense", "do uong").shown.map((c) => c.id),
    ).toEqual(["c"]);
    expect(
      buildDrawerView(cats, usage, "expense", "AN SANG").shown.map((c) => c.id),
    ).toEqual(["d"]);
  });
  it("tìm chỉ trong tab hiện tại; không khớp thì báo", () => {
    const v = buildDrawerView(cats, usage, "expense", "luong");
    expect(v.shown).toHaveLength(0);
    expect(v.hint).toBe("Không có danh mục nào khớp");
  });
});

describe("drawerHint", () => {
  it("ba trạng thái gợi ý", () => {
    expect(drawerHint("", 10)).toBe("Dùng nhiều nhất trước");
    expect(drawerHint("   ", 10)).toBe("Dùng nhiều nhất trước");
    expect(drawerHint("ca", 3)).toBe("3 kết quả");
    expect(drawerHint("zz", 0)).toBe("Không có danh mục nào khớp");
  });
});

describe("applyCategory", () => {
  it("đặt luôn loại giao dịch theo danh mục được chọn", () => {
    const s = initialFormState("2026-11-16T08:56:00+07:00");
    const next = applyCategory(s, { id: "e", type: "income" });
    expect(next.type).toBe("income");
    expect(next.categoryId).toBe("e");
    expect(next.digits).toBe(s.digits);
  });
});
