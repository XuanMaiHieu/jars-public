import { addDays, addMonths, formatVnd, type SearchQuery } from "@jars/core";

export type DatePreset =
  | "all"
  | "thisMonth"
  | "lastMonth"
  | "last3Months"
  | "thisYear"
  | "lastYear"
  | "custom";

export interface SearchFilters {
  /** Chữ thô người dùng gõ. */
  text: string;
  type: "all" | "income" | "expense";
  categoryIds: string[];
  date: DatePreset;
  /** `YYYY-MM-DD`, chỉ dùng khi `date = "custom"`. */
  from?: string;
  to?: string;
  minAmount?: number;
  maxAmount?: number;
}

export const EMPTY_FILTERS: SearchFilters = {
  text: "",
  type: "all",
  categoryIds: [],
  date: "all",
};

const PRESETS: readonly DatePreset[] = [
  "all",
  "thisMonth",
  "lastMonth",
  "last3Months",
  "thisYear",
  "lastYear",
  "custom",
];
const TYPES: readonly SearchFilters["type"][] = ["all", "income", "expense"];

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ID_REGEX = /^[A-Za-z0-9_-]+$/;
const INT_REGEX = /^\d+$/;

function isValidDate(s: string): boolean {
  const m = DATE_REGEX.exec(s);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const back = new Date(Date.UTC(y, mo - 1, d));
  return (
    back.getUTCFullYear() === y &&
    back.getUTCMonth() === mo - 1 &&
    back.getUTCDate() === d
  );
}

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function parseAmount(v: string | undefined): number | undefined {
  if (v === undefined || !INT_REGEX.test(v)) return undefined;
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

/** Bộ lọc → tham số URL; bỏ giá trị mặc định. */
export function filtersToParams(f: SearchFilters): Record<string, string> {
  const p: Record<string, string> = {};
  if (f.text !== "") p.q = f.text;
  if (f.type !== "all") p.type = f.type;
  if (f.categoryIds.length > 0) p.cat = f.categoryIds.join(",");
  if (f.date !== "all") p.date = f.date;
  if (f.date === "custom") {
    if (f.from !== undefined) p.from = f.from;
    if (f.to !== undefined) p.to = f.to;
  }
  if (f.minAmount !== undefined) p.min = String(f.minAmount);
  if (f.maxAmount !== undefined) p.max = String(f.maxAmount);
  return p;
}

/** Tham số URL → bộ lọc. Bỏ qua giá trị rác, không ném lỗi. */
export function paramsToFilters(
  p: Record<string, string | string[] | undefined>,
): SearchFilters {
  const f: SearchFilters = { ...EMPTY_FILTERS, categoryIds: [] };

  f.text = first(p.q) ?? "";

  const type = first(p.type);
  const typeMatch = TYPES.find((t) => t === type);
  if (typeMatch) f.type = typeMatch;

  const cat = first(p.cat);
  if (cat !== undefined) {
    const ids = cat
      .split(",")
      .map((s) => s.trim())
      .filter((s) => ID_REGEX.test(s));
    f.categoryIds = [...new Set(ids)];
  }

  const date = first(p.date);
  const dateMatch = PRESETS.find((d) => d === date);
  if (dateMatch) f.date = dateMatch;
  if (f.date === "custom") {
    let from = first(p.from);
    let to = first(p.to);
    if (from !== undefined && !isValidDate(from)) from = undefined;
    if (to !== undefined && !isValidDate(to)) to = undefined;
    if (from !== undefined && to !== undefined && from > to) {
      [from, to] = [to, from];
    }
    if (from === undefined && to === undefined) f.date = "all";
    if (from !== undefined) f.from = from;
    if (to !== undefined) f.to = to;
  }

  let min = parseAmount(first(p.min));
  let max = parseAmount(first(p.max));
  if (min !== undefined && max !== undefined && min > max) {
    [min, max] = [max, min];
  }
  if (min !== undefined) f.minAmount = min;
  if (max !== undefined) f.maxAmount = max;
  return f;
}

/** Khoảng ngày của preset, `today` là `YYYY-MM-DD` giờ VN. Ném lỗi nếu `today` sai. */
export function presetRange(
  preset: DatePreset,
  today: string,
): { from?: string; to?: string } {
  const month = today.slice(0, 7);
  const year = Number(today.slice(0, 4));
  switch (preset) {
    case "all":
    case "custom":
      return {};
    case "thisMonth":
      return { from: `${month}-01`, to: today };
    case "lastMonth":
      return {
        from: `${addMonths(month, -1)}-01`,
        to: addDays(`${month}-01`, -1),
      };
    case "last3Months":
      return { from: `${addMonths(month, -2)}-01`, to: today };
    case "thisYear":
      return { from: `${String(year).padStart(4, "0")}-01-01`, to: today };
    case "lastYear": {
      const y = String(year - 1).padStart(4, "0");
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    }
  }
}

/** Bộ lọc → `SearchQuery`: trim chữ, bỏ trường rỗng. */
export function filtersToQuery(f: SearchFilters, today: string): SearchQuery {
  const q: SearchQuery = {};
  const text = f.text.trim();
  if (text !== "") q.text = text;
  if (f.type !== "all") q.type = f.type;
  if (f.categoryIds.length > 0) q.categoryIds = [...f.categoryIds];
  const range =
    f.date === "custom"
      ? { from: f.from, to: f.to }
      : presetRange(f.date, today);
  if (range.from !== undefined) q.from = range.from;
  if (range.to !== undefined) q.to = range.to;
  if (f.minAmount !== undefined) q.minAmount = f.minAmount;
  if (f.maxAmount !== undefined) q.maxAmount = f.maxAmount;
  return q;
}

/** Số bộ lọc đang bật (Loại, Thời gian, Danh mục, Số tiền); không tính chữ. */
export function activeFilterCount(f: SearchFilters): number {
  let n = 0;
  if (f.type !== "all") n++;
  if (f.date !== "all") n++;
  if (f.categoryIds.length > 0) n++;
  if (f.minAmount !== undefined || f.maxAmount !== undefined) n++;
  return n;
}

/**
 * Tiền rút gọn ("50k", "1,5tr", "1,2tỷ"), cùng dạng với `formatAxisMoney` của
 * `@jars/ui`. Không import được vì `@jars/ui/components` kéo react-native vào
 * test Vitest (Node); số lẻ nghìn dưới 1tr dùng dạng đầy đủ để không bị làm tròn.
 */
function shortMoney(n: number): string {
  if (n < 1_000_000) {
    return n % 1000 === 0 ? `${n / 1000}k` : formatVnd(n, { symbol: false });
  }
  const compact = (div: number, unit: string) =>
    `${(Math.round(n / (div / 10)) / 10).toString().replace(".", ",")}${unit}`;
  return n >= 1_000_000_000
    ? compact(1_000_000_000, "tỷ")
    : compact(1_000_000, "tr");
}

function dayMonth(date: string, withYear: boolean): string {
  const [y = "", m = "", d = ""] = date.split("-");
  return withYear ? `${d}/${m}/${y}` : `${d}/${m}`;
}

function dateLabel(f: SearchFilters, today: string): string {
  const month = Number(today.slice(5, 7));
  const year = Number(today.slice(0, 4));
  switch (f.date) {
    case "all":
      return "Thời gian";
    case "thisMonth":
      return `Tháng ${month}`;
    case "lastMonth":
      return `Tháng ${Number(addMonths(today.slice(0, 7), -1).slice(5, 7))}`;
    case "last3Months":
      return "3 tháng";
    case "thisYear":
      return `Năm ${year}`;
    case "lastYear":
      return `Năm ${year - 1}`;
    case "custom": {
      const { from, to } = f;
      if (from !== undefined && to !== undefined) {
        const withYear = from.slice(0, 4) !== to.slice(0, 4);
        return `${dayMonth(from, withYear)}–${dayMonth(to, withYear)}`;
      }
      if (from !== undefined) return `Từ ${dayMonth(from, false)}`;
      if (to !== undefined) return `Đến ${dayMonth(to, false)}`;
      return "Thời gian";
    }
  }
}

/** Nhãn bốn chip lọc; chưa lọc thì là tên chip. */
export function chipLabels(
  f: SearchFilters,
  categoryName: (id: string) => string | undefined,
  today: string,
): { type: string; date: string; category: string; amount: string } {
  const type =
    f.type === "expense" ? "Chi" : f.type === "income" ? "Thu" : "Loại";

  let category = "Danh mục";
  const [firstId] = f.categoryIds;
  if (firstId !== undefined) {
    const name = categoryName(firstId) ?? "Danh mục đã xoá";
    const extra = f.categoryIds.length - 1;
    category = extra > 0 ? `${name} +${extra}` : name;
  }

  let amount = "Số tiền";
  if (f.minAmount !== undefined && f.maxAmount !== undefined) {
    amount = `${shortMoney(f.minAmount)}–${shortMoney(f.maxAmount)}`;
  } else if (f.minAmount !== undefined) {
    amount = `≥ ${shortMoney(f.minAmount)}`;
  } else if (f.maxAmount !== undefined) {
    amount = `≤ ${shortMoney(f.maxAmount)}`;
  }

  return { type, date: dateLabel(f, today), category, amount };
}

const PARAM_KEYS = [
  "q",
  "type",
  "cat",
  "date",
  "from",
  "to",
  "min",
  "max",
] as const;

/**
 * Như `filtersToParams` nhưng liệt kê đủ mọi khoá: khoá không còn dùng nhận
 * `undefined` để `router.setParams` xoá khỏi URL (setParams chỉ gộp, không thay thế).
 */
export function filtersToParamsPatch(
  f: SearchFilters,
): Record<(typeof PARAM_KEYS)[number], string | undefined> {
  const p = filtersToParams(f);
  return {
    q: p.q,
    type: p.type,
    cat: p.cat,
    date: p.date,
    from: p.from,
    to: p.to,
    min: p.min,
    max: p.max,
  };
}
