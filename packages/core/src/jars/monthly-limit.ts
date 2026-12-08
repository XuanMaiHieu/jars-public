import type {
  JarMonthlyLimitStatus,
  JarMonthlyLimitView,
  JarsMonthlyLimitSummary,
  JarView,
} from "../domain/types";
import { daysInCalendarMonth } from "./bills";

export interface EvaluateJarMonthlyLimitInput {
  month: string;
  todayVn: string;
  limit: number;
  monthSpent: number;
  billExcluded: number;
  billOverpay: number;
  balance: number;
  reserved: number;
}

const WARN_THRESHOLD_PCT = 80;

function computeStatus(
  spent: number,
  limit: number,
  pct: number,
): JarMonthlyLimitStatus {
  if (spent > limit) return "over";
  if (pct >= WARN_THRESHOLD_PCT) return "warn";
  return "ok";
}

function computeDaysLeft(month: string, todayVn: string): number | null {
  const totalDays = daysInCalendarMonth(month);
  const currentMonth = todayVn.slice(0, 7);
  if (month < currentMonth) return null;
  if (month > currentMonth) return totalDays;
  const day = Number(todayVn.slice(8, 10));
  return Math.max(1, totalDays - day + 1);
}

/** Tính trạng thái giới hạn chi tháng của một hũ chi tiêu (chi ngoài khoản cố định + phần vượt khoản cố định). */
export function evaluateJarMonthlyLimit(
  input: EvaluateJarMonthlyLimitInput,
): JarMonthlyLimitView {
  const spent = Math.max(0, input.monthSpent - input.billExcluded);
  const remaining = input.limit - spent;
  const freeBalance = input.balance - input.reserved;
  const spendableNow = Math.min(remaining, freeBalance);
  const pct = input.limit > 0 ? (spent / input.limit) * 100 : 0;
  const daysLeft = computeDaysLeft(input.month, input.todayVn);
  const perDay =
    daysLeft === null ? null : Math.floor(Math.max(0, remaining) / daysLeft);

  return {
    month: input.month,
    limit: input.limit,
    spent,
    billExcluded: input.billExcluded,
    billOverpay: input.billOverpay,
    remaining,
    freeBalance,
    spendableNow,
    pct,
    daysLeft,
    perDay,
    status: computeStatus(spent, input.limit, pct),
  };
}

/** Tổng hợp giới hạn chi tháng trên các hũ chi tiêu có đặt `monthlyLimit`. */
export function summarizeMonthlyLimits(
  views: readonly JarView[],
  month: string,
): JarsMonthlyLimitSummary | null {
  let jarCount = 0;
  let totalLimit = 0;
  let totalSpent = 0;

  for (const jar of views) {
    if (jar.kind !== "spend" || !jar.monthlyLimitStatus) continue;
    jarCount += 1;
    totalLimit += jar.monthlyLimitStatus.limit;
    totalSpent += jar.monthlyLimitStatus.spent;
  }

  if (jarCount === 0) return null;
  const totalRemaining = totalLimit - totalSpent;
  const pct = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;

  return {
    month,
    jarCount,
    totalLimit,
    totalSpent,
    totalRemaining,
    pct,
    status: computeStatus(totalSpent, totalLimit, pct),
  };
}
