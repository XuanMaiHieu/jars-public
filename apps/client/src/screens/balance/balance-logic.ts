import {
  addMonths,
  type CheckpointListItem,
  formatVnDate,
  formatVnd,
  type MonthSummary,
} from "@jars/core";

/** Phần của `MonthSummary` mà thẻ tổng kết cần. */
export type SummaryBalanceFields = Pick<
  MonthSummary,
  | "income"
  | "expense"
  | "opening"
  | "closing"
  | "adjustments"
  | "projected"
  | "startCheckpoint"
>;

/** "dd/MM" của một thời điểm ISO (giờ VN). */
export function shortDate(iso: string): string {
  return formatVnDate(iso, "short").slice(0, 5);
}

function monthNumber(month: string): number {
  return Number(month.split("-")[1]);
}

/* ------------------------------------------------------------------ */
/* Thẻ tổng kết                                                         */
/* ------------------------------------------------------------------ */

export interface Headline {
  label: string;
  /** Số lớn (số nguyên VND, có thể âm). */
  value: number;
  /** true → hiển thị có dấu +/− (trường hợp "Thu − chi tháng này"). */
  signed: boolean;
  /** Nhãn "DỰ KIẾN". */
  projected: boolean;
  negative: boolean;
}

export function buildHeadline(
  month: string,
  nowMonth: string,
  s: SummaryBalanceFields,
): Headline {
  if (s.closing === null) {
    const net = s.income - s.expense;
    return {
      label: "Thu − chi tháng này",
      value: net,
      signed: true,
      projected: false,
      negative: net < 0,
    };
  }
  return {
    label: month === nowMonth ? "Số dư hiện tại" : "Số dư cuối tháng",
    value: s.closing,
    signed: false,
    projected: s.projected,
    negative: s.closing < 0,
  };
}

export interface OpeningRow {
  /** Tên Material Symbols. */
  icon: "history" | "info";
  label: string;
  /** Giá trị đã định dạng; null = không có (chưa từng chốt). */
  value: string | null;
  /** Số tiền thô khi là số (để tô màu err nếu âm). */
  amount: number | null;
}

/**
 * Dòng "Đầu tháng". `firstCheckpointAt` = `at` của lần chốt đầu tiên trong toàn bộ
 * dữ liệu (null = chưa từng chốt).
 */
export function buildOpeningRow(
  month: string,
  s: SummaryBalanceFields,
  firstCheckpointAt: string | null,
): OpeningRow {
  if (s.opening !== null) {
    return {
      icon: "history",
      label: `Đầu tháng · chuyển từ T${monthNumber(addMonths(month, -1))}`,
      value: formatVnd(s.opening, { symbol: false }),
      amount: s.opening,
    };
  }
  if (s.startCheckpoint) {
    return {
      icon: "history",
      label: `Đầu tháng · chốt ${shortDate(s.startCheckpoint.at)}`,
      value: formatVnd(s.startCheckpoint.amount, { symbol: false }),
      amount: s.startCheckpoint.amount,
    };
  }
  return {
    icon: "info",
    label: "Chưa có số dư",
    value:
      firstCheckpointAt === null
        ? null
        : `Bắt đầu từ lần chốt ${shortDate(firstCheckpointAt)}`,
    amount: null,
  };
}

/** Lần chốt sớm nhất trong danh sách (không phụ thuộc thứ tự mảng). */
export function firstCheckpointAt(
  list: readonly Pick<CheckpointListItem, "at">[] | undefined,
): string | null {
  if (!list || list.length === 0) return null;
  let best = list[0]?.at ?? null;
  for (const c of list) {
    if (best === null || Date.parse(c.at) < Date.parse(best)) best = c.at;
  }
  return best;
}

/** "Điều chỉnh khi chốt +X"; null khi không có điều chỉnh. */
export function adjustmentLine(adjustments: number): string | null {
  if (adjustments === 0) return null;
  return `Điều chỉnh khi chốt ${formatVnd(adjustments, { sign: "always" })}`;
}

/** Nút "Chốt số dư" chỉ có ở tháng hiện tại. */
export function canCheckpoint(month: string, nowMonth: string): boolean {
  return month === nowMonth;
}

/** Ô "Số dư" của desktop và ô thứ 4 của Thống kê: dòng phụ "đầu tháng X". */
export function openingShort(s: SummaryBalanceFields): string | null {
  const amount = s.opening ?? s.startCheckpoint?.amount ?? null;
  return amount === null
    ? null
    : `đầu tháng ${formatVnd(amount, { symbol: false })}`;
}

/* ------------------------------------------------------------------ */
/* Dòng lần chốt trong danh sách                                        */
/* ------------------------------------------------------------------ */

/** Dòng phụ: "Điều chỉnh +X · 22:41" / "Bắt đầu tính số dư · 00:00". */
export function checkpointSubline(
  adjustment: number | null,
  time: string,
): string {
  if (adjustment === null) return `Bắt đầu tính số dư · ${time}`;
  if (adjustment === 0) return `Khớp số app tính · ${time}`;
  return `Điều chỉnh ${formatVnd(adjustment, { sign: "always", symbol: false })} · ${time}`;
}

/* ------------------------------------------------------------------ */
/* Sheet chốt số dư                                                     */
/* ------------------------------------------------------------------ */

/**
 * Biểu thức khởi đầu của bàn phím tính: bằng số app đang tính. Null → "0".
 * Số âm cũng về "0" (bàn phím tính chưa nhập được số âm — giới hạn đã biết).
 */
export function defaultExpression(appBalance: number | null): string {
  return appBalance !== null && appBalance > 0 ? String(appBalance) : "0";
}

/** Kết quả `evaluateExpression` của bàn phím tính (khai báo lại để logic này không phụ thuộc UI). */
export type ExpressionResult =
  | { ok: true; value: number }
  | { ok: false; reason: string };

export type ResolvedAmount =
  | { ok: true; value: number }
  | { ok: false; reason: string };

/**
 * Số dư thật sẽ chốt. `untouchedAmount` != null khi sửa lần chốt mà chưa bấm phím: giữ
 * nguyên số gốc (kể cả số âm, biểu thức chưa biểu diễn được). Ngược lại lấy kết quả biểu
 * thức; không hợp lệ (âm, chia 0, tràn) thì không chốt được.
 */
export function resolveAmount(
  result: ExpressionResult,
  untouchedAmount: number | null,
): ResolvedAmount {
  if (untouchedAmount !== null) return { ok: true, value: untouchedAmount };
  return result.ok
    ? { ok: true, value: result.value }
    : { ok: false, reason: result.reason };
}

export interface DiffInfo {
  text: string;
  /** "ok" = khớp; "info" = có chênh lệch / lần đầu. */
  tone: "ok" | "info";
  /** Chênh lệch (null khi chưa có số app tính). */
  diff: number | null;
}

export function diffInfo(typed: number, appBalance: number | null): DiffInfo {
  if (appBalance === null) {
    return {
      text: "Lần chốt đầu tiên, app bắt đầu tính số dư từ số này",
      tone: "info",
      diff: null,
    };
  }
  const diff = typed - appBalance;
  if (diff === 0) {
    return { text: "Khớp với số app đang tính", tone: "ok", diff };
  }
  return {
    text: `Chênh lệch ${formatVnd(diff, { sign: "always" })} sẽ được ghi lại`,
    tone: "info",
    diff,
  };
}

/** Không cho chốt ở tương lai: quá `nowIso` thì kéo về `nowVnIso`. */
export function clampAt(at: string, nowVnIso: string): string {
  return Date.parse(at) > Date.parse(nowVnIso) ? nowVnIso : at;
}

/**
 * "Lần chốt trước: dd/MM/yyyy · X ₫": lần chốt gần nhất có `at` trước `at` đang chọn
 * (bỏ qua `excludeId` khi sửa). Null nếu không có.
 */
export function previousCheckpointText(
  list: readonly CheckpointListItem[] | undefined,
  at: string,
  excludeId?: string,
): string | null {
  let best: CheckpointListItem | null = null;
  for (const c of list ?? []) {
    if (c.id === excludeId) continue;
    if (Date.parse(c.at) >= Date.parse(at)) continue;
    if (best === null || Date.parse(c.at) > Date.parse(best.at)) best = c;
  }
  return best === null
    ? null
    : `Lần chốt trước: ${formatVnDate(best.at, "short")} · ${formatVnd(best.amount)}`;
}

/**
 * Số app đang tính khi sửa một lần chốt: số dư ngay trước lúc chốt
 * = amount − adjustment (null với lần chốt đầu tiên).
 */
export function appBalanceOfCheckpoint(
  c: Pick<CheckpointListItem, "amount" | "adjustment">,
): number | null {
  return c.adjustment === null ? null : c.amount - c.adjustment;
}

/* ------------------------------------------------------------------ */
/* Nhắc khi sửa giao dịch cũ                                            */
/* ------------------------------------------------------------------ */

/**
 * Sau khi thêm/sửa/xoá giao dịch: nếu có `occurred_at` ≤ `at` của lần chốt mới nhất
 * thì trả câu nhắc, ngược lại null. `occurredAts` gồm cả thời điểm cũ khi sửa ngày.
 */
export function staleTransactionNotice(
  occurredAts: readonly string[],
  checkpoints: readonly Pick<CheckpointListItem, "at">[],
): string | null {
  let latest: string | null = null;
  for (const c of checkpoints) {
    if (latest === null || Date.parse(c.at) > Date.parse(latest)) {
      latest = c.at;
    }
  }
  if (latest === null) return null;
  const cut = Date.parse(latest);
  if (!occurredAts.some((o) => Date.parse(o) <= cut)) return null;
  return `Giao dịch trước lần chốt ${shortDate(latest)} nên không làm đổi số dư`;
}
