import {
  type Category,
  formatVnd,
  highlightRanges,
  type TransactionListItem,
  toVnIso,
} from "@jars/core";
import { signedAmount, signedText } from "../month/month-model";
import {
  type DatePreset,
  presetRange,
  type SearchFilters,
} from "./search-params";

/* ---------------- Gộp thay đổi bộ lọc ---------------- */

/** Thay đổi một phần bộ lọc; giá trị `undefined` nghĩa là bỏ trường đó. */
export type FilterPatch = {
  [K in keyof SearchFilters]?: SearchFilters[K] | undefined;
};

/** Áp `patch` lên `base`; trường `undefined` bị xoá (tương thích exactOptionalPropertyTypes). */
export function mergeFilters(
  base: SearchFilters,
  patch: FilterPatch,
): SearchFilters {
  const merged: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete merged[k];
    else merged[k] = v;
  }
  return merged as unknown as SearchFilters;
}

/** Patch xoá mọi bộ lọc (giữ chữ đang tìm). */
export const CLEAR_FILTERS_PATCH: FilterPatch = {
  type: "all",
  categoryIds: [],
  date: "all",
  from: undefined,
  to: undefined,
  minAmount: undefined,
  maxAmount: undefined,
};

/* ---------------- Nhóm theo ngày (có năm) ---------------- */

const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;

/** "T2, 17/11/2025" từ `YYYY-MM-DD`. Ngày sai định dạng trả nguyên chuỗi. */
export function searchDayLabel(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const weekday = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  return `${WEEKDAY_SHORT[weekday] ?? ""}, ${m[3]}/${m[2]}/${m[1]}`;
}

export interface SearchDayItem {
  row: TransactionListItem;
  /** "08:04", giờ VN. */
  time: string;
  /** Có dấu, không ký hiệu ₫: "−28.000". */
  amountText: string;
}

export interface SearchDayGroup {
  /** `YYYY-MM-DD` giờ VN. */
  key: string;
  /** "T2, 17/11/2025". */
  label: string;
  /** Thu − chi của ngày (chỉ phần đã tải). */
  net: number;
  totalText: string;
  items: SearchDayItem[];
}

/**
 * Nhóm kết quả theo ngày giờ VN, giữ nguyên thứ tự đầu vào (mới nhất trước).
 * Ngày trải qua nhiều tháng/năm nên nhãn luôn có năm.
 */
export function groupSearchByDay(
  rows: readonly TransactionListItem[],
): SearchDayGroup[] {
  const groups: SearchDayGroup[] = [];
  const byKey = new Map<string, SearchDayGroup>();
  for (const row of rows) {
    const vn = toVnIso(row.occurredAt);
    const key = vn.slice(0, 10);
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        label: searchDayLabel(key),
        net: 0,
        totalText: "",
        items: [],
      };
      byKey.set(key, group);
      groups.push(group);
    }
    const signed = signedAmount(row);
    group.net += signed;
    group.items.push({
      row,
      time: vn.slice(11, 16),
      amountText: signedText(signed),
    });
  }
  for (const g of groups) g.totalText = signedText(g.net);
  return groups;
}

/* ---------------- Dòng tổng ---------------- */

/** "23 giao dịch · Chi −1.250.000 · Thu +0": vế bằng 0 thì ẩn. */
export function searchSummaryText(
  total: number,
  totals: { income: number; expense: number },
): string {
  const parts = [`${total} giao dịch`];
  if (totals.expense > 0) {
    parts.push(`Chi −${formatVnd(totals.expense, { symbol: false })}`);
  }
  if (totals.income > 0) {
    parts.push(`Thu +${formatVnd(totals.income, { symbol: false })}`);
  }
  return parts.join(" · ");
}

/* ---------------- Tô đậm phần khớp ---------------- */

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

/** Cắt `original` thành đoạn khớp / không khớp theo `highlightRanges`. */
export function splitHighlight(
  original: string,
  text: string,
): HighlightSegment[] {
  const s = original.normalize("NFC");
  if (s === "") return [];
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const { start, end } of highlightRanges(s, text)) {
    if (start > cursor) {
      segments.push({ text: s.slice(cursor, start), highlight: false });
    }
    segments.push({ text: s.slice(start, end), highlight: true });
    cursor = end;
  }
  if (cursor < s.length) {
    segments.push({ text: s.slice(cursor), highlight: false });
  }
  return segments;
}

/* ---------------- Số tiền Từ / Đến ---------------- */

/** Chuỗi chữ số thô ("" / "0" = không giới hạn) → số nguyên VND. */
export function digitsToAmount(digits: string): number | undefined {
  if (!/^\d+$/.test(digits)) return undefined;
  const n = Number(digits);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

export function amountToDigits(n: number | undefined): string {
  return n === undefined ? "0" : String(n);
}

/** Nội dung ô Từ / Đến: "50.000 ₫" hoặc "Không giới hạn". */
export function amountFieldText(n: number | undefined): string {
  return n === undefined ? "Không giới hạn" : formatVnd(n);
}

export const AMOUNT_RANGE_ERROR = "“Từ” không được lớn hơn “Đến”.";

/** Lỗi hiện dưới hai ô; `null` khi hợp lệ. */
export function validateAmountRange(
  min: number | undefined,
  max: number | undefined,
): string | null {
  return min !== undefined && max !== undefined && min > max
    ? AMOUNT_RANGE_ERROR
    : null;
}

export interface AmountPreset {
  label: string;
  min?: number;
  max?: number;
}

export const AMOUNT_PRESETS: readonly AmountPreset[] = [
  { label: "Dưới 50k", max: 50_000 },
  { label: "50k–200k", min: 50_000, max: 200_000 },
  { label: "200k–1tr", min: 200_000, max: 1_000_000 },
  { label: "Trên 1tr", min: 1_000_000 },
];

/* ---------------- Thời gian ---------------- */

export const DATE_OPTIONS: readonly { value: DatePreset; label: string }[] = [
  { value: "all", label: "Tất cả thời gian" },
  { value: "thisMonth", label: "Tháng này" },
  { value: "lastMonth", label: "Tháng trước" },
  { value: "last3Months", label: "3 tháng gần đây" },
  { value: "thisYear", label: "Năm nay" },
  { value: "lastYear", label: "Năm trước" },
  { value: "custom", label: "Tuỳ chọn…" },
];

/** `YYYY-MM-DD` → "17/11" (hoặc "17/11/2025"). */
export function shortDate(date: string, withYear = false): string {
  const [y = "", m = "", d = ""] = date.split("-");
  return withYear ? `${d}/${m}/${y}` : `${d}/${m}`;
}

/** Khoảng ngày bên phải mỗi lựa chọn: "01/11 – 17/11"; Tuỳ chọn có gợi ý riêng. */
export function dateOptionHint(preset: DatePreset, today: string): string {
  if (preset === "all") return "";
  if (preset === "custom") return "Chọn Từ / Đến";
  const { from, to } = presetRange(preset, today);
  return from !== undefined && to !== undefined
    ? `${shortDate(from)} – ${shortDate(to)}`
    : "";
}

/** Lỗi khi Từ > Đến (tuỳ chọn ngày); `null` khi hợp lệ. */
export function validateDateRange(
  from: string | undefined,
  to: string | undefined,
): string | null {
  return from !== undefined && to !== undefined && from > to
    ? "Ngày bắt đầu phải trước hoặc trùng ngày kết thúc."
    : null;
}

/* ---------------- Danh mục ---------------- */

export interface CategoryOption {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  deleted: boolean;
}

export interface CategoryGroup {
  type: "expense" | "income";
  label: "Chi" | "Thu";
  options: CategoryOption[];
}

/**
 * Nhóm danh mục để chọn: Chi rồi Thu (chỉ nhóm của Loại đang lọc). Danh mục đã
 * xoá chỉ hiện khi còn giao dịch (`usage > 0`) hoặc đang được chọn.
 */
export function buildCategoryGroups(
  categories: readonly Category[],
  usage: ReadonlyMap<string, number>,
  selected: readonly string[],
  type: SearchFilters["type"],
): CategoryGroup[] {
  const groups: CategoryGroup[] = [];
  const defs = [
    { type: "expense", label: "Chi" },
    { type: "income", label: "Thu" },
  ] as const;
  for (const def of defs) {
    if (type !== "all" && type !== def.type) continue;
    const options = categories
      .filter((c) => c.type === def.type)
      .filter(
        (c) =>
          c.deletedAt === null ||
          (usage.get(c.id) ?? 0) > 0 ||
          selected.includes(c.id),
      )
      .sort(
        (a, b) =>
          Number(a.deletedAt !== null) - Number(b.deletedAt !== null) ||
          a.sortOrder - b.sortOrder ||
          a.name.localeCompare(b.name, "vi"),
      )
      .map((c) => ({
        id: c.id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        deleted: c.deletedAt !== null,
      }));
    if (options.length > 0) groups.push({ ...def, options });
  }
  return groups;
}

/** Nút áp dụng của sheet Danh mục. */
export function categoryApplyLabel(count: number): string {
  return count > 0 ? `Áp dụng (${count} danh mục)` : "Áp dụng";
}

/** Bật/tắt một id trong danh sách chọn, giữ thứ tự chọn. */
export function toggleId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/**
 * Bỏ các id danh mục không thuộc `type` đang lọc (chúng bị ẩn trong sheet Danh mục
 * nên không được đếm/áp). `type = "all"` giữ nguyên; id không có trong danh sách giữ lại.
 */
export function pruneCategoriesForType(
  ids: readonly string[],
  type: SearchFilters["type"],
  categories: readonly Category[],
): string[] {
  if (type === "all") return [...ids];
  const typeOf = new Map(categories.map((c) => [c.id, c.type]));
  return ids.filter((id) => {
    const t = typeOf.get(id);
    return t === undefined || t === type;
  });
}
