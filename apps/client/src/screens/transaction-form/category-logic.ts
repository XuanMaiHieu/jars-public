/** Logic thuần của drawer danh mục (W-01). */
import { type FormState, filterByName, type TxType } from "./form-logic";

export interface DrawerCategory {
  id: string;
  name: string;
  type: TxType;
  icon: string | null;
  color: string | null;
  sortOrder: number;
}

/**
 * Xếp danh mục dùng nhiều nhất lên trước (theo số giao dịch); bằng nhau thì giữ thứ tự
 * `sortOrder`. `usage` thiếu id = 0.
 */
export function sortByUsage<T extends { id: string; sortOrder: number }>(
  items: readonly T[],
  usage: ReadonlyMap<string, number> | undefined,
): T[] {
  return [...items].sort((a, b) => {
    const diff = (usage?.get(b.id) ?? 0) - (usage?.get(a.id) ?? 0);
    return diff !== 0 ? diff : a.sortOrder - b.sortOrder;
  });
}

/** Chọn danh mục trong drawer: đặt luôn loại giao dịch theo danh mục đó. */
export function applyCategory(
  state: FormState,
  category: { id: string; type: TxType },
): FormState {
  return { ...state, categoryId: category.id, type: category.type };
}

/** Dòng gợi ý dưới ô tìm của drawer. */
export function drawerHint(query: string, resultCount: number): string {
  if (query.trim() === "") return "Dùng nhiều nhất trước";
  return resultCount > 0
    ? `${resultCount} kết quả`
    : "Không có danh mục nào khớp";
}

export interface DrawerView<T extends DrawerCategory> {
  expenseCount: number;
  incomeCount: number;
  /** Danh mục của tab hiện tại sau khi xếp và lọc. */
  shown: T[];
  hint: string;
}

/** Dữ liệu cho drawer: số danh mục từng loại, lưới (xếp theo mức dùng, lọc không dấu), gợi ý. */
export function buildDrawerView<T extends DrawerCategory>(
  categories: readonly T[],
  usage: ReadonlyMap<string, number> | undefined,
  tab: TxType,
  query: string,
): DrawerView<T> {
  const ofTab = sortByUsage(
    categories.filter((c) => c.type === tab),
    usage,
  );
  const shown = filterByName(ofTab, query);
  return {
    expenseCount: categories.filter((c) => c.type === "expense").length,
    incomeCount: categories.filter((c) => c.type === "income").length,
    shown,
    hint: drawerHint(query, shown.length),
  };
}
