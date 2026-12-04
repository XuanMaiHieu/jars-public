import type { IncomeRuleRow } from "@jars/db";
import { parseCategoryIds } from "../budgets/category-ids";
import { JarsError } from "../domain/errors";
import type { GoalCyclesView } from "../domain/jar-plan-views";
import { incomeRuleLinesJsonSchema } from "../domain/schemas";
import type { IncomeRule, Jar, JarGoalProgress } from "../domain/types";
import { daysBetween } from "../loans/effect";
import { foldVn } from "../search/text";

const BPS_MAX = 10_000;

export interface SuggestFeedBpsInput {
  target: number;
  currentBalance?: number;
  /** Phần còn thiếu tính từ `goalRoom` (PRD-08 §2.5); ưu tiên hơn `target - currentBalance`. */
  missing?: number;
  /** Số lần nạp còn lại (> 0), hoặc suy từ (today, deadline) theo tháng. */
  remainingFeeds?: number;
  today?: string;
  /** Hạn kỳ ưu tiên (`priorityDeadline`) hoặc hạn gốc `YYYY-MM-DD`. */
  deadline?: string;
  /** Mức nạp TB mỗi lần của hũ mẹ, hoặc tính từ các lần > 0 trong parentFeeds. */
  averageParentFeed?: number;
  parentFeeds?: readonly number[];
}

const ELIGIBLE_SPEND_JAR_NAMES: ReadonlySet<string> = new Set([
  "huong thu",
  "qua & le",
  "qua le",
  "qua va le",
  "suc khoe",
  "thiet yeu",
]);

/**
 * Mục tiêu chỉ được tách từ hũ Tăng trưởng (`kind === "saving"`)
 * hoặc hũ `spend` thuộc nhóm Hưởng thụ, Quà & Lễ, Sức khỏe, Thiết yếu (so tên NFC đã gấp dấu).
 */
export function isGoalParentEligible(jar: Pick<Jar, "kind" | "name">): boolean {
  if (jar.kind === "saving") return true;
  if (jar.kind !== "spend") return false;
  const folded = foldVn(jar.name.normalize("NFC")).trim().replace(/\s+/g, " ");
  return ELIGIBLE_SPEND_JAR_NAMES.has(folded);
}

/**
 * Xác định hũ hiệu lực của một khoản chi (PRD-04 v2 §4.5):
 * `override ?? jar của danh mục ?? null` ("Chưa xếp hũ").
 * Nếu truyền `openJarIds`, override hoặc danh mục trỏ tới hũ đã xoá/đóng sẽ tự rơi về bước kế tiếp.
 */
export function jarOf(
  txId: string,
  categoryId: string,
  overrides: ReadonlyMap<string, string>,
  categoryJars: ReadonlyMap<string, string>,
  openJarIds?: ReadonlySet<string>,
): string | null {
  const ovr = overrides.get(txId);
  if (ovr !== undefined && (openJarIds === undefined || openJarIds.has(ovr))) {
    return ovr;
  }
  const cat = categoryJars.get(categoryId);
  if (cat !== undefined && (openJarIds === undefined || openJarIds.has(cat))) {
    return cat;
  }
  return null;
}

/** Tiến độ của một hũ mục tiêu tại `today` (`YYYY-MM-DD`, giờ VN). */
export function goalProgress(
  target: number,
  balance: number,
  deadline: string,
  today: string,
  fixed?: { feedMonthly: number; monthReceived: number },
  cycles?: GoalCyclesView,
): JarGoalProgress {
  if (cycles !== undefined) {
    const currentLine = cycles.cycles.find(
      (c) => c.index === cycles.currentIndex,
    );
    const currentDone = currentLine
      ? currentLine.spentCapped + currentLine.savedAllocated
      : 0;
    return {
      target,
      remaining: cycles.missing,
      pct:
        target > 0
          ? Math.min(100, Math.max(0, (currentDone / target) * 100))
          : 0,
      daysToDeadline: daysBetween(today, cycles.priorityDeadline),
      monthReceived: fixed?.monthReceived ?? null,
      feedMonthly: fixed?.feedMonthly ?? null,
      cycles,
    };
  }
  return {
    target,
    remaining: Math.max(0, target - balance),
    pct: target > 0 ? Math.max(0, (balance / target) * 100) : 0,
    daysToDeadline: daysBetween(today, deadline),
    monthReceived: fixed?.monthReceived ?? null,
    feedMonthly: fixed?.feedMonthly ?? null,
  };
}

/**
 * Số tháng còn lại tới hạn, có xét ngày trong tháng.
 * Trả `null` khi hạn đã đến hoặc đã qua.
 */
export function monthsUntilDeadline(
  today: string,
  deadline: string,
): number | null {
  if (deadline <= today) return null;
  const ty = Number(today.slice(0, 4));
  const tm = Number(today.slice(5, 7));
  const td = Number(today.slice(8, 10));
  const dy = Number(deadline.slice(0, 4));
  const dm = Number(deadline.slice(5, 7));
  const dd = Number(deadline.slice(8, 10));
  const rawMonths = (dy - ty) * 12 + (dm - tm) - (dd < td ? 1 : 0);
  return Math.max(1, rawMonths);
}

/**
 * Gợi ý tỉ lệ `feed_bps` (0..10000) để hũ mục tiêu đạt `target` đúng hạn (PRD-04 v2 §4.6).
 * Trả `null` nếu thiếu dữ liệu, hạn đã qua hoặc hũ mẹ chưa có mức nạp trung bình dương.
 */
export function suggestFeedBps(input: SuggestFeedBpsInput): number | null {
  if (!Number.isSafeInteger(input.target) || input.target <= 0) return null;
  let needed: number;
  if (input.missing !== undefined) {
    if (!Number.isSafeInteger(input.missing) || input.missing < 0) return null;
    needed = input.missing;
  } else {
    const currentBalance = input.currentBalance ?? 0;
    if (!Number.isSafeInteger(currentBalance)) return null;
    needed = Math.max(0, input.target - currentBalance);
  }
  if (needed === 0) return 0;

  let feeds: number | null = null;
  if (input.remainingFeeds !== undefined) {
    if (!Number.isFinite(input.remainingFeeds) || input.remainingFeeds <= 0) {
      return null;
    }
    feeds = input.remainingFeeds;
  } else if (input.today !== undefined && input.deadline !== undefined) {
    feeds = monthsUntilDeadline(input.today, input.deadline);
  }
  if (feeds === null || feeds <= 0) return null;

  let avgFeed: number | null = null;
  if (input.averageParentFeed !== undefined) {
    avgFeed = input.averageParentFeed;
  } else if (input.parentFeeds !== undefined) {
    const positive = input.parentFeeds.filter(
      (n) => Number.isFinite(n) && n > 0,
    );
    if (positive.length > 0) {
      avgFeed = positive.reduce((sum, n) => sum + n, 0) / positive.length;
    }
  }
  if (avgFeed === null || !Number.isFinite(avgFeed) || avgFeed <= 0) {
    return null;
  }

  const rawBps = Math.ceil((needed * BPS_MAX) / (feeds * avgFeed));
  return Math.min(BPS_MAX, Math.max(0, rawBps));
}

/** Chuyển một dòng DB `income_rules` sang kiểu domain `IncomeRule`. */
export function toIncomeRule(row: IncomeRuleRow): IncomeRule {
  const parsed = incomeRuleLinesJsonSchema.safeParse(row.lines);
  if (!parsed.success) {
    throw new JarsError("VALIDATION", parsed.error.message, {
      details: parsed.error.issues,
    });
  }
  return {
    id: row.id,
    name: row.name,
    categoryIds: parseCategoryIds(row.categoryIds),
    lines: parsed.data,
    autoApply: row.autoApply === 1,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
    origin: row.origin,
  };
}
