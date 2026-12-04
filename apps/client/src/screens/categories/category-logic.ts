import {
  CATEGORY_NAME_MAX_LENGTH,
  type Category,
  type CategoryType,
  JarsError,
  normalizeCategoryName,
} from "@jars/core";
import { categoryStyle } from "@jars/ui";

export const TYPE_LABEL: Record<CategoryType, string> = {
  expense: "Chi",
  income: "Thu",
};

/** Icon gợi ý thêm ngoài bộ trong category-style.json (tên Material Symbols snake_case). */
const EXTRA_ICONS = [
  "local_cafe",
  "local_bar",
  "local_pizza",
  "local_grocery_store",
  "local_mall",
  "local_offer",
  "local_pharmacy",
  "local_hospital",
  "fastfood",
  "ramen_dining",
  "cake",
  "wine_bar",
  "kitchen",
  "wifi",
  "phone_android",
  "laptop",
  "tv",
  "music_note",
  "movie",
  "camera_alt",
  "sports_soccer",
  "pets",
  "child_care",
  "spa",
  "menu_book",
  "beach_access",
  "train",
  "directions_bus",
  "directions_bike",
  "car_repair",
  "lightbulb",
  "water",
  "account_balance_wallet",
  "attach_money",
  "trending_up",
  "card_giftcard",
  "celebration",
  "cleaning_services",
  "handyman",
  "apartment",
  "family_restroom",
  "star",
  "shopping_cart",
  "more_horiz",
] as const;

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

/** Bộ icon cho picker: icon của design trước, rồi bộ gợi ý thêm (không trùng). */
export const ICON_OPTIONS: readonly string[] = unique([
  ...categoryStyle.categories.map((c) => c.icon),
  ...EXTRA_ICONS,
]);

/** Bảng màu cho picker: các màu của category-style.json (không trùng, giữ thứ tự). */
export const COLOR_OPTIONS: readonly string[] = unique(
  categoryStyle.categories.map((c) => c.color),
);

/** Tên icon có tồn tại trong glyph map của MaterialIcons (kebab-case) hay không. */
export function isKnownIcon(
  name: string,
  glyphMap: Readonly<Record<string, unknown>>,
): boolean {
  return Object.hasOwn(glyphMap, name.trim().replaceAll("_", "-"));
}

/** Giữ lại những icon có trong glyph map (loại tên sai để không vẽ ô trống). */
export function validIcons(
  names: readonly string[],
  glyphMap: Readonly<Record<string, unknown>>,
): string[] {
  return names.filter((n) => isKnownIcon(n, glyphMap));
}

/** Đưa giá trị hiện tại lên đầu nếu chưa có trong danh sách (vd màu/icon tuỳ biến cũ). */
export function withCurrent(
  options: readonly string[],
  current: string | null,
): string[] {
  if (!current || options.includes(current)) return [...options];
  return [current, ...options];
}

export function countByType(
  categories: readonly Category[],
): Record<CategoryType, number> {
  const out: Record<CategoryType, number> = { expense: 0, income: 0 };
  for (const c of categories) {
    if (c.deletedAt === null) out[c.type] += 1;
  }
  return out;
}

/** Danh mục chưa xoá của một loại, giữ thứ tự (sortOrder, tên) mà server trả về. */
export function visibleOfType(
  categories: readonly Category[],
  type: CategoryType,
): Category[] {
  return categories.filter((c) => c.deletedAt === null && c.type === type);
}

export interface CategoryFormValues {
  name: string;
  type: CategoryType;
  icon: string | null;
  color: string | null;
}

export function formFromCategory(c: Category): CategoryFormValues {
  return { name: c.name, type: c.type, icon: c.icon, color: c.color };
}

export function emptyForm(type: CategoryType): CategoryFormValues {
  return {
    name: "",
    type,
    icon: ICON_OPTIONS[0] ?? null,
    color: COLOR_OPTIONS[0] ?? null,
  };
}

/** Lỗi nhập tên (null = hợp lệ). Khớp luật của core: bỏ khoảng trắng đầu/cuối, 1..40 ký tự. */
export function validateName(raw: string): string | null {
  const name = normalizeCategoryName(raw);
  if (name.length === 0) return "Vui lòng nhập tên danh mục.";
  if (name.length > CATEGORY_NAME_MAX_LENGTH) {
    return `Tên tối đa ${CATEGORY_NAME_MAX_LENGTH} ký tự.`;
  }
  return null;
}

/** Form có khác bản gốc không (để bật nút Lưu). */
export function isDirty(
  initial: CategoryFormValues,
  current: CategoryFormValues,
): boolean {
  return (
    normalizeCategoryName(initial.name) !==
      normalizeCategoryName(current.name) ||
    initial.type !== current.type ||
    initial.icon !== current.icon ||
    initial.color !== current.color
  );
}

/** Phần thay đổi gửi lên server khi sửa (chỉ field khác bản gốc). */
export function buildPatch(
  initial: CategoryFormValues,
  current: CategoryFormValues,
): Partial<CategoryFormValues> {
  const patch: Partial<CategoryFormValues> = {};
  const name = normalizeCategoryName(current.name);
  if (name !== normalizeCategoryName(initial.name)) patch.name = name;
  if (current.type !== initial.type) patch.type = current.type;
  if (current.icon !== initial.icon) patch.icon = current.icon;
  if (current.color !== initial.color) patch.color = current.color;
  return patch;
}

export interface FormError {
  field: "name" | "type" | "form";
  message: string;
}

/** Lỗi từ core → thông báo tiếng Việt gắn đúng ô. */
export function mapSaveError(e: unknown): FormError {
  if (e instanceof JarsError) {
    if (e.code === "DUPLICATE_NAME") {
      return {
        field: "name",
        message: "Đã có danh mục cùng tên. Hãy chọn tên khác.",
      };
    }
    if (e.code === "CATEGORY_TYPE_LOCKED") {
      return {
        field: "type",
        message: "Không đổi được loại vì danh mục này đã có giao dịch.",
      };
    }
    if (e.code === "VALIDATION") {
      return { field: "name", message: "Tên danh mục không hợp lệ." };
    }
    return { field: "form", message: e.messageVi };
  }
  if (e instanceof Error && e.message) {
    return { field: "form", message: e.message };
  }
  return { field: "form", message: "Đã xảy ra lỗi. Vui lòng thử lại." };
}

export interface CategoryMonthStat {
  count: number;
  /** Tổng VND (số nguyên, luôn dương) của giao dịch tháng này. */
  total: number;
}

/** Gộp giao dịch của một tháng theo danh mục (bỏ giao dịch đã xoá). */
export function monthStatsByCategory(
  rows: readonly {
    categoryId: string;
    amount: number;
    deletedAt: string | null;
  }[],
): Map<string, CategoryMonthStat> {
  const out = new Map<string, CategoryMonthStat>();
  for (const r of rows) {
    if (r.deletedAt !== null) continue;
    const cur = out.get(r.categoryId) ?? { count: 0, total: 0 };
    cur.count += 1;
    cur.total += r.amount;
    out.set(r.categoryId, cur);
  }
  return out;
}

/** Ghi chú khoá loại; `count` null = chưa biết số giao dịch (lỗi vừa gặp khi lưu). */
export function lockNote(count: number | null): string {
  return count === null
    ? "Không đổi được loại vì danh mục đã có giao dịch."
    : `Không đổi được loại vì đã có ${count} giao dịch.`;
}

export function deleteNote(name: string): string {
  return `Giao dịch cũ vẫn giữ tên “${name}”, chỉ ẩn khỏi ô chọn.`;
}
