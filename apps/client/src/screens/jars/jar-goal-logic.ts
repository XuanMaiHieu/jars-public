import {
  BPS_MAX,
  type IncomeRule,
  isGoalParentEligible,
  JAR_NAME_MAX_LENGTH,
  type JarView,
  normalizeCategoryName,
  suggestFeedBps,
} from "@jars/core";
import {
  addMonthsToDate,
  bpsToPercentText,
  roundK,
  shortVnd,
  vnd,
} from "./jar-shared";

export {
  evaluateFixedGoalPlan,
  type FixedGoalPlanEvaluation,
  resolveGoalFixedMonthlyFeed,
} from "./jar-goal-fixed-logic";

export type GoalWarningLevel = "ok" | "note" | "warn" | "over";

export interface ActiveGoalPlanEvaluation {
  kind: "active";
  level: GoalWarningLevel;
  suggestedBps: number;
  effectiveBps: number;
  pctText: string;
  needPerMonth: number;
  keepPerMonth: number;
  needLine: string;
  keepLine: string;
  fixTermMonths: number | null;
  fixTermDate: string | null;
  fixTermPct: number | null;
  fixInitAmount: number | null;
  fixInitPct: number | null;
  deadlinePassed: false;
}

export interface OverdueGoalPlanEvaluation {
  kind: "overdue";
  deadlinePassed: true;
  overdueLine: string;
}

export interface ReachedGoalPlanEvaluation {
  kind: "reached";
  deadlinePassed: false;
}

export type GoalPlanEvaluation =
  | ActiveGoalPlanEvaluation
  | OverdueGoalPlanEvaluation
  | ReachedGoalPlanEvaluation;

/** Chọn tỉ lệ ghi khi lưu; quá hạn vẫn ưu tiên giá trị người dùng vừa nhập. */
export function resolveGoalFeedBps(params: {
  evaluation: GoalPlanEvaluation;
  customFeedBps: number | null;
  previousFeedBps: number | null | undefined;
}): number {
  if (params.evaluation.kind === "active") {
    return params.evaluation.effectiveBps;
  }
  return params.customFeedBps ?? params.previousFeedBps ?? 0;
}

/** Ước lượng mức nạp TB/tháng của hũ mẹ từ công thức chia (ưu tiên fixed > monthIn). */
export function estimateParentMonthlyFeed(
  parent: JarView,
  rules: readonly IncomeRule[],
): number {
  for (const r of rules) {
    const line = r.lines.find((l) => l.jarId === parent.id);
    if (line?.kind === "fixed" && line.value > 0) return line.value;
  }
  if (parent.monthIn > 0) return parent.monthIn;
  return parent.kind === "saving" ? 4_000_000 : 1_400_000;
}

/** Đánh giá tỉ lệ nhận và cảnh báo 50% chi trung bình tháng (Quy ước #4: cảnh báo, KHÔNG chặn). */
export function evaluateGoalPlan(params: {
  parentName: string;
  parentBalance: number;
  avgParentFeed: number;
  avgParentSpend: number;
  siblingBps: number;
  target: number;
  currentGoalBalance: number;
  initTransfer: number;
  months: number | null;
  today: string;
  deadline: string;
  customFeedBps: number | null;
}): GoalPlanEvaluation {
  const {
    parentName,
    parentBalance,
    avgParentFeed,
    avgParentSpend,
    siblingBps,
    target,
    currentGoalBalance,
    initTransfer,
    months,
    today,
    deadline,
    customFeedBps,
  } = params;

  const safeInit = Math.max(
    0,
    Math.min(initTransfer, Math.max(0, parentBalance)),
  );
  const remainingTarget = Math.max(0, target - currentGoalBalance - safeInit);
  if (months === null) {
    if (remainingTarget === 0)
      return { kind: "reached", deadlinePassed: false };
    return {
      kind: "overdue",
      deadlinePassed: true,
      overdueLine: `Đã quá hạn ${deadline.slice(8, 10)}/${deadline.slice(5, 7)}/${deadline.slice(0, 4)} — còn thiếu ${vnd(remainingTarget)}.`,
    };
  }
  const safeMonths = months;

  const rawSuggested =
    suggestFeedBps({
      target: Math.max(1, target),
      currentBalance: currentGoalBalance + safeInit,
      today,
      deadline,
      averageParentFeed: avgParentFeed,
    }) ??
    Math.min(
      BPS_MAX,
      Math.ceil(
        (remainingTarget * BPS_MAX) / (safeMonths * Math.max(1, avgParentFeed)),
      ),
    );

  const maxAllowedBps = Math.max(0, BPS_MAX - siblingBps);
  const effectiveBps = Math.min(
    maxAllowedBps,
    Math.max(0, customFeedBps ?? rawSuggested),
  );

  const needPerMonth = Math.round(remainingTarget / safeMonths);
  const splitPerMonth = Math.round((avgParentFeed * effectiveBps) / BPS_MAX);
  const keepPerMonth = Math.max(0, avgParentFeed - splitPerMonth);
  const rawNeededPct =
    avgParentFeed > 0 ? Math.round((needPerMonth / avgParentFeed) * 100) : 0;

  let level: GoalWarningLevel = "ok";
  if (
    rawSuggested > maxAllowedBps ||
    rawNeededPct > Math.round((maxAllowedBps / BPS_MAX) * 100)
  ) {
    level = "over";
  } else if (avgParentSpend > 0 && keepPerMonth < avgParentSpend * 0.5) {
    level = "warn";
  } else if (avgParentSpend > 0 && keepPerMonth < avgParentSpend) {
    level = "note";
  }

  const pctText = bpsToPercentText(effectiveBps);
  const needLine = `Cần ~${shortVnd(needPerMonth)}/tháng ≈ ${rawNeededPct}% phần nạp của ${parentName}`;

  let keepLine: string;
  if (level === "over") {
    keepLine =
      "Mỗi lần nạp không đủ để kịp hạn. Lùi hạn hoặc chuyển trước một khoản.";
  } else if (level === "warn") {
    keepLine = `${parentName} chỉ còn ~${vnd(roundK(keepPerMonth))}/tháng để tiêu, dưới 50% mức bạn hay chi (${shortVnd(avgParentSpend)}). Dễ phải bù nhiều lần — có thể lùi hạn hoặc chuyển trước.`;
  } else if (level === "note") {
    keepLine = `${parentName} còn ~${vnd(roundK(keepPerMonth))}/tháng để tiêu, ít hơn mức bạn hay chi (${shortVnd(avgParentSpend)}). Ổn nếu muốn bớt tiêu để đạt mục tiêu.`;
  } else {
    keepLine = `${parentName} vẫn nhận ~${shortVnd(keepPerMonth)}/tháng để dùng như thường.`;
  }

  let fixTermMonths: number | null = null;
  let fixTermDate: string | null = null;
  let fixTermPct: number | null = null;
  if ((level === "warn" || level === "over") && avgParentFeed > 0) {
    const m = Math.max(
      safeMonths + 1,
      Math.ceil(remainingTarget / (avgParentFeed * 0.5)),
    );
    fixTermMonths = m;
    fixTermDate = addMonthsToDate(today, m);
    fixTermPct = Math.min(
      100,
      Math.ceil((remainingTarget / m / avgParentFeed) * 100),
    );
  }

  let fixInitAmount: number | null = null;
  let fixInitPct: number | null = null;
  if (
    (level === "warn" || level === "over") &&
    parentBalance >= 500_000 &&
    avgParentFeed > 0
  ) {
    const suggested = Math.min(
      Math.floor(parentBalance / 100_000) * 100_000,
      Math.max(500_000, Math.round(target * 0.3)),
    );
    if (suggested > 0) {
      fixInitAmount = suggested;
      fixInitPct = Math.min(
        100,
        Math.ceil(
          (Math.max(0, target - currentGoalBalance - suggested) /
            Math.max(9, safeMonths) /
            avgParentFeed) *
            100,
        ),
      );
    }
  }

  return {
    kind: "active",
    level,
    suggestedBps: rawSuggested,
    effectiveBps,
    pctText,
    needPerMonth,
    keepPerMonth,
    needLine,
    keepLine,
    fixTermMonths,
    fixTermDate,
    fixTermPct,
    fixInitAmount,
    fixInitPct,
    deadlinePassed: false,
  };
}

/** Kiểm tra dữ liệu hợp lệ trước khi tạo/sửa mục tiêu (KHÔNG chặn cảnh báo 50%). */
export function validateGoalSubmission(params: {
  isEdit: boolean;
  name: string;
  parent: JarView | null;
  target: number | null;
  deadline: string | null;
  startDate: string;
  feedBps: number;
  siblingBps: number;
  initTransfer: number;
}): string | null {
  const cleanName = normalizeCategoryName(params.name);
  if (cleanName.length === 0) return "Nhập tên mục tiêu.";
  if (cleanName.length > JAR_NAME_MAX_LENGTH) {
    return `Tên tối đa ${JAR_NAME_MAX_LENGTH} ký tự.`;
  }
  if (!params.isEdit) {
    if (!params.parent || !isGoalParentEligible(params.parent)) {
      return "Mục tiêu chỉ tách từ Hưởng thụ, Quà & Lễ, Sức khỏe, Thiết yếu hoặc Tăng trưởng.";
    }
  }
  if (!params.target || params.target <= 0) {
    return "Nhập số tiền mục tiêu lớn hơn 0.";
  }
  if (!params.deadline) {
    return "Chọn hạn mục tiêu.";
  }
  if (params.deadline < params.startDate) {
    return "Hạn phải từ hôm nay trở đi.";
  }
  if (params.feedBps < 0 || params.feedBps + params.siblingBps > BPS_MAX) {
    return "Tổng tỉ lệ tách từ hũ mẹ không được vượt quá 100%.";
  }
  if (
    !params.isEdit &&
    params.initTransfer > 0 &&
    params.parent &&
    params.initTransfer > params.parent.balance
  ) {
    return `${params.parent.name} chỉ còn ${vnd(Math.max(0, params.parent.balance))} để chuyển trước.`;
  }
  return null;
}

export { formatMonthYear } from "./jar-shared";
