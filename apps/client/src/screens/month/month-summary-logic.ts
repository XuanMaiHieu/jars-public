import { addMonths, formatVnd, type MonthSummary } from "@jars/core";
import {
  buildHeadline,
  canCheckpoint,
  shortDate,
} from "../balance/balance-logic";
import type { TypeCounts } from "./month-model";

export type MonthSummaryInput = Pick<
  MonthSummary,
  | "income"
  | "expense"
  | "opening"
  | "closing"
  | "adjustments"
  | "projected"
  | "startCheckpoint"
  | "loanNet"
  | "investNet"
>;

/** Màu số dư: âm → "err". (Không import từ @jars/ui/components để logic chạy được trong Vitest.) */
function balanceToneOf(value: number): "tx" | "err" {
  return value < 0 ? "err" : "tx";
}

/** % thu nhập đã chi, làm tròn, kẹp 0–100 (cùng quy tắc `spentPercent` của @jars/ui). */
function spentPercent(income: number, expense: number): number {
  const spent = Math.abs(expense);
  if (spent === 0) return 0;
  if (income <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((spent / income) * 100)));
}

export type NetTone = "inc" | "exp" | "tx2";

export type OpeningModel =
  | {
      icon: "history";
      hasAmount: true;
      label: string;
      valueText: string;
      valueTone: "tx" | "err";
    }
  | { icon: "info"; hasAmount: false; fallbackText: string };

export interface OperatorLine {
  operator: "+" | "−";
  /** Dạng ngắn dùng trong phương trình desktop (không dấu). */
  equationText: string;
  /** Dạng có dấu dùng ở mobile / khi chưa có số đầu tháng. */
  mobileText: string;
}

export interface MonthSummaryViewModel {
  headlineLabel: string;
  headlineNumberText: string;
  headlineFullText: string;
  headlineTone: "tx" | "err";
  projectedBadge: string | null;
  canCheckpoint: boolean;
  hasClosing: boolean;
  showNetPill: boolean;
  netText: string;
  netTone: NetTone;
  incomeText: string;
  expenseText: string;
  incomeUnsignedText: string;
  expenseUnsignedText: string;
  incomeCountLabel: string;
  expenseCountLabel: string;
  mobileIncomeCountLabel: string;
  mobileExpenseCountLabel: string;
  spentPct: number;
  barTrackTone: "inc" | "s3";
  barFillPct: number;
  spentBadgeText: string | null;
  desktopSpentLabel: string;
  desktopSpentTone: "exp" | "tx3";
  opening: OpeningModel;
  adjustment: OperatorLine | null;
  loan: OperatorLine | null;
  invest: OperatorLine | null;
  pinnedBalanceText: string | null;
  pinnedBalanceTone: "tx" | "err";
}

export interface MonthSummaryModelInput {
  month: string;
  nowMonth: string;
  firstCheckpointAt: string | null;
  counts: TypeCounts;
  summary: MonthSummaryInput;
}

function buildOpening(
  month: string,
  summary: MonthSummaryInput,
  firstCheckpointAt: string | null,
): OpeningModel {
  if (summary.opening !== null) {
    const prev = Number(addMonths(month, -1).split("-")[1]);
    return {
      icon: "history",
      hasAmount: true,
      label: `Đầu tháng (T${prev})`,
      valueText: formatVnd(summary.opening, { symbol: false }),
      valueTone: balanceToneOf(summary.opening),
    };
  }
  if (summary.startCheckpoint !== null) {
    return {
      icon: "history",
      hasAmount: true,
      label: `Đầu tháng ${shortDate(summary.startCheckpoint.at)}`,
      valueText: formatVnd(summary.startCheckpoint.amount, { symbol: false }),
      valueTone: balanceToneOf(summary.startCheckpoint.amount),
    };
  }
  return {
    icon: "info",
    hasAmount: false,
    fallbackText:
      firstCheckpointAt === null
        ? "Chưa có số dư"
        : `Chưa có số dư · Bắt đầu từ lần chốt ${shortDate(firstCheckpointAt)}`,
  };
}

/** Mô hình hiển thị thuần của khối "Tổng kết tháng" (desktop, mobile, dải pin). */
export function buildMonthSummaryModel(
  input: MonthSummaryModelInput,
): MonthSummaryViewModel {
  const { month, nowMonth, firstCheckpointAt, counts, summary } = input;
  const head = buildHeadline(month, nowMonth, summary);
  const net = summary.income - summary.expense;
  const spentPct = spentPercent(summary.income, summary.expense);
  const hasIncome = summary.income > 0;
  const adjustment: OperatorLine | null =
    summary.adjustments === 0
      ? null
      : {
          operator: summary.adjustments > 0 ? "+" : "−",
          equationText: `Điều chỉnh ${formatVnd(Math.abs(summary.adjustments))}`,
          mobileText: `Điều chỉnh ${formatVnd(summary.adjustments, { sign: "always" })}`,
        };
  const loan: OperatorLine | null =
    summary.loanNet === 0
      ? null
      : {
          operator: summary.loanNet > 0 ? "+" : "−",
          equationText: `Mượn · nợ ${formatVnd(Math.abs(summary.loanNet), { symbol: false })}`,
          mobileText: `Mượn · nợ ${formatVnd(summary.loanNet, { sign: "always", symbol: false })}`,
        };
  const invest: OperatorLine | null =
    summary.investNet === 0
      ? null
      : {
          operator: summary.investNet > 0 ? "+" : "−",
          equationText: `Đầu tư ${formatVnd(Math.abs(summary.investNet), { symbol: false })}`,
          mobileText: `Đầu tư ${formatVnd(summary.investNet, { sign: "always", symbol: false })}`,
        };
  return {
    headlineLabel: head.label,
    headlineNumberText: head.signed
      ? formatVnd(head.value, { sign: "always", symbol: false })
      : formatVnd(head.value, { symbol: false }),
    headlineFullText: head.signed
      ? formatVnd(head.value, { sign: "always" })
      : formatVnd(head.value),
    headlineTone: head.negative ? "err" : "tx",
    projectedBadge: head.projected ? "dự kiến" : null,
    canCheckpoint: canCheckpoint(month, nowMonth),
    hasClosing: summary.closing !== null,
    showNetPill: summary.closing !== null,
    netText: formatVnd(net, { sign: "always", symbol: false }),
    netTone: net > 0 ? "inc" : net < 0 ? "exp" : "tx2",
    incomeText: formatVnd(summary.income, { sign: "always", symbol: false }),
    expenseText: formatVnd(-summary.expense, { sign: "always", symbol: false }),
    incomeUnsignedText: formatVnd(summary.income, { symbol: false }),
    expenseUnsignedText: formatVnd(summary.expense, { symbol: false }),
    incomeCountLabel: `Thu nhập · ${counts.income} GD`,
    expenseCountLabel: `Chi tiêu · ${counts.expense} GD`,
    mobileIncomeCountLabel: `Thu · ${counts.income} GD`,
    mobileExpenseCountLabel: `Chi · ${counts.expense} GD`,
    spentPct,
    barTrackTone: hasIncome ? "inc" : "s3",
    barFillPct: hasIncome ? spentPct : summary.expense > 0 ? 100 : 0,
    spentBadgeText: hasIncome ? `${spentPct}%` : null,
    desktopSpentLabel: hasIncome
      ? `Đã chi ${spentPct}%`
      : summary.expense > 0
        ? "Chưa có thu nhập"
        : "Chưa phát sinh",
    desktopSpentTone: hasIncome && spentPct > 0 ? "exp" : "tx3",
    opening: buildOpening(month, summary, firstCheckpointAt),
    adjustment,
    loan,
    invest,
    pinnedBalanceText:
      summary.closing !== null ? formatVnd(summary.closing) : null,
    pinnedBalanceTone:
      summary.closing !== null && summary.closing < 0 ? "err" : "tx",
  };
}

export const DEFAULT_SUMMARY_HEIGHT = 196;
export const PIN_SHOW_OFFSET = 20;
export const PIN_HIDE_HYSTERESIS = 16;

/**
 * Có hiện dải tóm tắt pin dưới header tháng (mobile) hay không.
 * Có độ trễ (hysteresis) để không nhấp nháy quanh ngưỡng.
 */
export function resolvePinnedVisibility(input: {
  scrollY: number;
  summaryHeight: number;
  currentlyPinned: boolean;
  hasContent: boolean;
}): boolean {
  const { scrollY, summaryHeight, currentlyPinned, hasContent } = input;
  if (!hasContent || !Number.isFinite(scrollY)) return false;
  const baseHeight =
    Number.isFinite(summaryHeight) && summaryHeight > 40
      ? summaryHeight
      : DEFAULT_SUMMARY_HEIGHT;
  const showAt = Math.max(48, baseHeight - PIN_SHOW_OFFSET);
  const hideAt = Math.max(24, showAt - PIN_HIDE_HYSTERESIS);
  return currentlyPinned ? scrollY >= hideAt : scrollY >= showAt;
}
