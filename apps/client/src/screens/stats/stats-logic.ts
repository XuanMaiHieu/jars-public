import {
  addDays,
  addMonths,
  buildSeries,
  formatVnd,
  nowIso,
  percentChange,
  type StatsBucket,
  type StatsPeriod,
  type StatsResult,
  startOfWeek,
  toVnIso,
} from "@jars/core";
import { EMPTY_FILTERS, filtersToParams } from "../search/search-params";

/* ------------------------------------------------------------------ */
/* Kỳ: điều hướng và nhãn                                               */
/* ------------------------------------------------------------------ */

/** Hôm nay theo giờ VN, `YYYY-MM-DD`. */
export function todayVn(iso: string = nowIso()): string {
  return toVnIso(iso).slice(0, 10);
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Ngày đầu của kỳ chứa `anchor`. */
export function periodStart(period: StatsPeriod, anchor: string): string {
  if (period === "week") return startOfWeek(anchor);
  if (period === "month") return `${anchor.slice(0, 7)}-01`;
  return `${anchor.slice(0, 4)}-01-01`;
}

/** Lùi/tiến `delta` kỳ. Trả ngày đầu của kỳ mới. */
export function shiftAnchor(
  period: StatsPeriod,
  anchor: string,
  delta: number,
): string {
  if (period === "week") return addDays(startOfWeek(anchor), 7 * delta);
  if (period === "month") return `${addMonths(anchor.slice(0, 7), delta)}-01`;
  return `${Number(anchor.slice(0, 4)) + delta}-01-01`;
}

/** Không cho tiến quá kỳ hiện tại: kỳ kế tiếp phải bắt đầu không muộn hơn hôm nay. */
export function canGoNext(
  period: StatsPeriod,
  anchor: string,
  today: string,
): boolean {
  return shiftAnchor(period, anchor, 1) <= today;
}

/** "2026-11-09" → "9/11" (hoặc "09/11" khi `padded`). */
export function formatDayMonth(date: string, padded = false): string {
  const d = Number(date.slice(8, 10));
  const m = Number(date.slice(5, 7));
  return padded ? `${pad2(d)}/${pad2(m)}` : `${d}/${m}`;
}

function weekRangeText(from: string, to: string): string {
  const crossYear = from.slice(0, 4) !== to.slice(0, 4);
  const f = formatDayMonth(from, true);
  const t = formatDayMonth(to, true);
  return crossYear
    ? `${f}/${from.slice(0, 4)} – ${t}/${to.slice(0, 4)}`
    : `${f} – ${t}`;
}

/** Kỳ đang diễn ra (hôm nay nằm trong kỳ). */
export function isCurrentPeriod(stats: StatsResult): boolean {
  return stats.todayIndex !== null;
}

export interface PeriodLabels {
  title: string;
  subtitle: string;
}

/** Tên kỳ + dòng phụ: "Tháng 11, 2026" · "1/11 – 16/11 · đang diễn ra". */
export function periodLabels(
  period: StatsPeriod,
  stats: StatsResult,
  today: string,
): PeriodLabels {
  const { from, to } = stats.range;
  const current = isCurrentPeriod(stats);
  const live = current ? " · đang diễn ra" : "";
  if (period === "month") {
    return {
      title: `Tháng ${Number(from.slice(5, 7))}, ${from.slice(0, 4)}`,
      subtitle: `${formatDayMonth(from)} – ${formatDayMonth(current ? today : to)}${live}`,
    };
  }
  if (period === "week") {
    const thisWeek = startOfWeek(today);
    const title =
      from === thisWeek
        ? "Tuần này"
        : from === addDays(thisWeek, -7)
          ? "Tuần trước"
          : `Tuần ${formatDayMonth(from, true)}`;
    return { title, subtitle: `${weekRangeText(from, to)}${live}` };
  }
  const lastMonth = current ? Number(today.slice(5, 7)) : 12;
  return {
    title: `Năm ${from.slice(0, 4)}`,
    subtitle: `T1 – T${lastMonth}${live}`,
  };
}

/** Nhãn tạm khi dữ liệu thống kê chưa tải xong để nút ‹ › không bị co sát lại. */
export function fallbackPeriodLabels(
  period: StatsPeriod,
  anchor: string,
  today: string,
): PeriodLabels {
  if (period === "month") {
    return {
      title: `Tháng ${Number(anchor.slice(5, 7))}, ${anchor.slice(0, 4)}`,
      subtitle: "Đang tải…",
    };
  }
  if (period === "week") {
    const from = startOfWeek(anchor);
    const to = addDays(from, 6);
    const thisWeek = startOfWeek(today);
    const title =
      from === thisWeek
        ? "Tuần này"
        : from === addDays(thisWeek, -7)
          ? "Tuần trước"
          : `Tuần ${formatDayMonth(from, true)}`;
    return { title, subtitle: weekRangeText(from, to) };
  }
  return {
    title: `Năm ${anchor.slice(0, 4)}`,
    subtitle: "Đang tải…",
  };
}

/* ------------------------------------------------------------------ */
/* Trục X, chọn điểm                                                    */
/* ------------------------------------------------------------------ */

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
const MONTH_TICKS: ReadonlySet<number> = new Set([1, 5, 10, 15, 20, 25, 30]);

/** Nhãn trục X, một phần tử mỗi cột; `null` = không ghi. */
export function xAxisLabels(
  period: StatsPeriod,
  count: number,
  wide: boolean,
): (string | null)[] {
  return Array.from({ length: count }, (_, i) => {
    if (period === "week") return WEEKDAYS[i] ?? null;
    if (period === "month")
      return MONTH_TICKS.has(i + 1) ? String(i + 1) : null;
    return wide ? `T${i + 1}` : String(i + 1);
  });
}

/** Tiêu đề điểm: "16/11" (tuần, tháng) hoặc "T11/26" (năm). */
export function pointTitle(period: StatsPeriod, bucketKey: string): string {
  if (period === "year") {
    return `T${Number(bucketKey.slice(5, 7))}/${bucketKey.slice(2, 4)}`;
  }
  return formatDayMonth(bucketKey, period === "week");
}

/** Điểm mặc định: hôm nay, hoặc điểm cuối nếu kỳ đã qua. */
export function defaultSelection(
  todayIndex: number | null,
  count: number,
): number {
  return todayIndex ?? Math.max(count - 1, 0);
}

/** Điểm đang chọn hợp lệ; ngoài vùng có dữ liệu (sau hôm nay) hoặc chưa chọn → mặc định. */
export function resolveSelection(
  selected: number | null,
  todayIndex: number | null,
  count: number,
): number {
  const last = defaultSelection(todayIndex, count);
  if (selected === null || selected < 0 || selected > last) return last;
  return selected;
}

/* ------------------------------------------------------------------ */
/* Chuỗi vẽ                                                             */
/* ------------------------------------------------------------------ */

export interface ChartData {
  /** Chi (liền). */
  expense: (number | null)[];
  /** Thu (liền). */
  income: (number | null)[];
  /** Chi kỳ trước (đứt), cắt/đệm `null` cho đủ số cột. */
  prev: (number | null)[];
}

const fit = (arr: (number | null)[], n: number): (number | null)[] =>
  Array.from({ length: n }, (_, i) => arr[i] ?? null);

/**
 * Tuần/tháng: lũy kế, dừng ở hôm nay. Năm: giá trị từng tháng.
 * Kỳ trước dài/ngắn hơn kỳ này thì cắt/đệm `null` cho khớp số cột.
 */
export function buildChartData(
  period: StatsPeriod,
  stats: StatsResult,
): ChartData {
  const cumulative = period !== "year";
  const n = stats.buckets.length;
  const pick = (b: readonly StatsBucket[], k: "income" | "expense") =>
    b.map((x) => x[k]);
  const cur = { cumulative, cutAt: stats.todayIndex };
  return {
    expense: buildSeries(pick(stats.buckets, "expense"), cur),
    income: buildSeries(pick(stats.buckets, "income"), cur),
    prev: fit(
      buildSeries(pick(stats.prevBuckets, "expense"), {
        cumulative,
        cutAt: null,
      }),
      n,
    ),
  };
}

/* ------------------------------------------------------------------ */
/* Dải số của điểm đang chọn                                            */
/* ------------------------------------------------------------------ */

export interface PrevCompare {
  text: string;
  /** exp = chi cao hơn (xấu); inc = chi thấp hơn hoặc bằng. */
  tone: "exp" | "inc";
}

export interface SelectionInfo {
  title: string;
  expenseLabel: string;
  incomeLabel: string;
  prevLabel: string;
  expense: string;
  income: string;
  prev: string;
  /** "+1.000" / "−2.000" (Thu − Chi). */
  net: string;
  netNegative: boolean;
  /** Null khi kỳ trước = 0 hoặc không có. */
  prevCompare: PrevCompare | null;
}

const SEL_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;

/** Tiêu đề điểm chọn: "Ngày 16/11" / "T2, 09/11" / "Tháng 8/2026". */
export function selectionTitle(period: StatsPeriod, bucketKey: string): string {
  if (period === "year") {
    return `Tháng ${Number(bucketKey.slice(5, 7))}/${bucketKey.slice(0, 4)}`;
  }
  if (period === "month") return `Ngày ${formatDayMonth(bucketKey)}`;
  const wd = new Date(`${bucketKey}T00:00:00Z`).getUTCDay();
  return `${SEL_WEEKDAYS[wd]}, ${formatDayMonth(bucketKey, true)}`;
}

/** "+X" / "−X" cho Thu − Chi (0 → "+0"). */
export function netText(income: number, expense: number): string {
  const d = income - expense;
  return `${d < 0 ? "−" : "+"}${formatVnd(Math.abs(d), { symbol: false })}`;
}

/** So Chi với kỳ trước; null khi kỳ trước = 0/không có. */
export function prevCompare(
  expense: number | null | undefined,
  prev: number | null | undefined,
): PrevCompare | null {
  if (!prev || expense === null || expense === undefined) return null;
  const pc = Math.round(((expense - prev) / prev) * 100);
  if (pc === 0) return { text: "Chi bằng kỳ trước", tone: "inc" };
  return {
    text: `Chi ${pc > 0 ? "cao" : "thấp"} hơn ${Math.abs(pc)}%`,
    tone: pc > 0 ? "exp" : "inc",
  };
}

const money = (n: number | null | undefined): string =>
  n === null || n === undefined ? "—" : formatVnd(n, { symbol: false });

function prevLabelOf(period: StatsPeriod, stats: StatsResult): string {
  if (period === "week") return "Tuần trước";
  if (period === "month") {
    const key = stats.prevBuckets[0]?.key ?? stats.range.from;
    return `Tháng ${Number(key.slice(5, 7))}`;
  }
  return `Chi ${Number(stats.range.from.slice(0, 4)) - 1}`;
}

export function selectionInfo(
  period: StatsPeriod,
  stats: StatsResult,
  data: ChartData,
  index: number,
): SelectionInfo {
  const cum = period !== "year";
  return {
    title: selectionTitle(
      period,
      stats.buckets[index]?.key ?? stats.range.from,
    ),
    expenseLabel: cum ? "Chi lũy kế" : "Chi",
    incomeLabel: cum ? "Thu lũy kế" : "Thu",
    prevLabel: prevLabelOf(period, stats),
    expense: money(data.expense[index]),
    income: money(data.income[index]),
    prev: money(data.prev[index]),
    net: netText(data.income[index] ?? 0, data.expense[index] ?? 0),
    netNegative: (data.income[index] ?? 0) < (data.expense[index] ?? 0),
    prevCompare: prevCompare(data.expense[index], data.prev[index]),
  };
}

/** Nhãn đọc màn hình của từng cột. */
export function columnAriaLabels(
  period: StatsPeriod,
  stats: StatsResult,
): string[] {
  return stats.buckets.map((b) => pointTitle(period, b.key));
}

/* ------------------------------------------------------------------ */
/* Đầu card: số chi, % so kỳ trước                                       */
/* ------------------------------------------------------------------ */

export interface HeadInfo {
  label: string;
  amount: string;
  /** `null` khi kỳ trước = 0 (ẩn chip). */
  delta: { text: string; direction: "up" | "down" | "flat" } | null;
  /** "so với 1/10 – 16/10 (6.500.000 ₫)". */
  compareText: string;
}

function prevPointKeys(stats: StatsResult): StatsBucket[] {
  const upto =
    stats.todayIndex === null ? stats.prevBuckets.length : stats.todayIndex + 1;
  return stats.prevBuckets.slice(0, Math.min(upto, stats.prevBuckets.length));
}

function compareRangeText(period: StatsPeriod, stats: StatsResult): string {
  const pts = prevPointKeys(stats);
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last) return "kỳ trước";
  if (period === "year") {
    const y = first.key.slice(0, 4);
    if (stats.todayIndex === null) return `năm ${y}`;
    const m = Number(last.key.slice(5, 7));
    return m === 1 ? `T1/${y}` : `T1 – T${m}/${y}`;
  }
  if (period === "week") {
    if (stats.todayIndex === null || stats.todayIndex === 6) {
      return `tuần ${weekRangeText(first.key, last.key)}`;
    }
    const to = WEEKDAYS[pts.length - 1];
    return pts.length === 1 ? `${to} tuần trước` : `T2 – ${to} tuần trước`;
  }
  return `${formatDayMonth(first.key)} – ${formatDayMonth(last.key)}`;
}

export function buildHead(
  period: StatsPeriod,
  stats: StatsResult,
  today: string,
): HeadInfo {
  const current = isCurrentPeriod(stats);
  const { from, to } = stats.range;
  let label: string;
  if (period === "month") {
    label = current
      ? "Đã chi tháng này"
      : `Đã chi tháng ${Number(from.slice(5, 7))}/${from.slice(0, 4)}`;
  } else if (period === "week") {
    label =
      from === startOfWeek(today)
        ? "Đã chi tuần này"
        : `Đã chi tuần ${weekRangeText(from, to)}`;
  } else {
    label = `Đã chi năm ${from.slice(0, 4)}`;
  }
  const cur = stats.totals.expense;
  const prev = stats.prevTotalsSamePoint.expense;
  const pct = percentChange(cur, prev);
  const delta =
    pct === null
      ? null
      : {
          text: `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%`,
          direction: (pct > 0 ? "up" : pct < 0 ? "down" : "flat") as
            | "up"
            | "down"
            | "flat",
        };
  return {
    label,
    amount: formatVnd(cur, { symbol: false }),
    delta,
    compareText: `so với ${compareRangeText(period, stats)} (${formatVnd(prev)})`,
  };
}

/* ------------------------------------------------------------------ */
/* 4 ô số                                                               */
/* ------------------------------------------------------------------ */

export type CardTone = "inc" | "exp" | "err" | "tx";

export interface StatCardInfo {
  label: string;
  value: string;
  tone: CardTone;
  sub: string;
}

/** Số bucket đã trôi qua (gồm hôm nay); kỳ đã qua = cả kỳ. */
export function elapsedCount(stats: StatsResult): number {
  return stats.todayIndex === null
    ? stats.buckets.length
    : stats.todayIndex + 1;
}

/** Số dư của tháng đang xem (từ `MonthSummary`), dùng cho ô thứ 4 của kỳ Tháng. */
export interface MonthBalanceInfo {
  closing: number | null;
  /** Dòng phụ "đầu tháng X"; null = không có. */
  openingText: string | null;
}

export function buildCards(
  period: StatsPeriod,
  stats: StatsResult,
  balance?: MonthBalanceInfo | null,
): StatCardInfo[] {
  const { income, expense, incomeCount, expenseCount } = stats.totals;
  const current = isCurrentPeriod(stats);
  const net = income - expense;
  const n = elapsedCount(stats);
  const avg = n > 0 ? Math.round(expense / n) : 0;

  let fourth: StatCardInfo;
  if (period === "year") {
    const prevTotal = stats.prevBuckets.reduce((s, b) => s + b.expense, 0);
    fourth = {
      label: "TB chi / tháng",
      value: formatVnd(avg, { symbol: false }),
      tone: "tx",
      sub:
        prevTotal > 0
          ? `năm ${Number(stats.range.from.slice(0, 4)) - 1}: ${formatVnd(
              Math.round(prevTotal / 12),
              { symbol: false },
            )}`
          : `${n} tháng${current ? " đã qua" : ""}`,
    };
  } else if (period === "month" && balance && balance.closing !== null) {
    fourth = {
      label: "Số dư",
      value: formatVnd(balance.closing, { symbol: false }),
      tone: balance.closing < 0 ? "err" : "tx",
      sub: balance.openingText ?? "",
    };
  } else {
    fourth = {
      label: "TB chi / ngày",
      value: formatVnd(avg, { symbol: false }),
      tone: "tx",
      sub: `${n} ngày${current ? " đã qua" : ""}`,
    };
  }

  return [
    {
      label: "Thu",
      value: formatVnd(income, { sign: "always", symbol: false }),
      tone: "inc",
      sub:
        incomeCount > 0
          ? `${incomeCount} giao dịch`
          : current
            ? "chưa có"
            : "không có",
    },
    {
      label: "Chi",
      value: formatVnd(-expense, { sign: "always", symbol: false }),
      tone: "exp",
      sub:
        expenseCount > 0
          ? `${expenseCount} giao dịch`
          : current
            ? "chưa có"
            : "không có",
    },
    {
      label: "Chênh lệch",
      value: formatVnd(net, { sign: "always", symbol: false }),
      tone: net < 0 ? "err" : "tx",
      sub: "Thu − Chi",
    },
    fourth,
  ];
}

/* ------------------------------------------------------------------ */
/* Chi nhiều nhất                                                       */
/* ------------------------------------------------------------------ */

export interface TopCategoryRef {
  name: string;
  icon: string | null;
  color: string | null;
}

export interface TopRow {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  amountText: string;
  /** 0–100 cho thanh; tối thiểu 1 khi có chi. */
  percent: number;
  detail: string;
}

export const TOP_LIMIT_MOBILE = 5;
export const TOP_LIMIT_DESKTOP = 8;

export function buildTopRows(
  stats: StatsResult,
  categories: ReadonlyMap<string, TopCategoryRef>,
  limit: number,
): TopRow[] {
  const total = stats.totals.expense;
  return stats.topExpense.slice(0, limit).map((t) => {
    const cat = categories.get(t.categoryId);
    const percent =
      total > 0 ? Math.max(1, Math.round((t.amount / total) * 100)) : 0;
    return {
      id: t.categoryId,
      name: cat?.name ?? "Danh mục đã xoá",
      icon: cat?.icon ?? null,
      color: cat?.color ?? null,
      amountText: formatVnd(t.amount, { symbol: false }),
      percent,
      detail: `${percent}% · ${t.count} lần`,
    };
  });
}

export function isEmptyPeriod(stats: StatsResult): boolean {
  return stats.totals.incomeCount === 0 && stats.totals.expenseCount === 0;
}

/**
 * Tham số URL của `/tim-kiem` khi bấm một dòng "Chi nhiều nhất": loại Chi,
 * danh mục đó, khoảng ngày của kỳ đang xem.
 */
export function topCategorySearchParams(
  categoryId: string,
  range: { from: string; to: string },
): Record<string, string> {
  return filtersToParams({
    ...EMPTY_FILTERS,
    type: "expense",
    categoryIds: [categoryId],
    date: "custom",
    from: range.from,
    to: range.to,
  });
}
