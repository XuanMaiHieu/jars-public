import { monthsUntilDeadline } from "@jars/core";
import { addMonthsToDate, formatMonthYear, vnd } from "./jar-shared";

export interface ActiveFixedGoalPlanEvaluation {
  kind: "active";
  suggestedMonthly: number;
  effectiveMonthly: number;
  monthsToFinish: number;
  finishMonth: string;
  monthsEarly: number;
  overAverage: boolean;
  lowKeep: boolean;
  missesDeadline: boolean;
  deadlinePassed: false;
  keepPerMonth: number;
  warning: string | null;
}

export interface OverdueFixedGoalPlanEvaluation {
  kind: "overdue";
  deadlinePassed: true;
  warning: string;
}

export interface ReachedFixedGoalPlanEvaluation {
  kind: "reached";
  deadlinePassed: false;
  warning: null;
}

export type FixedGoalPlanEvaluation =
  | ActiveFixedGoalPlanEvaluation
  | OverdueFixedGoalPlanEvaluation
  | ReachedFixedGoalPlanEvaluation;

/** Số tách cố định luôn lấy từ ô người dùng vừa nhập, kể cả khi đã quá hạn. */
export function resolveGoalFixedMonthlyFeed(monthlyFeed: number): number {
  return monthlyFeed;
}

/** ADR 23: gợi ý làm tròn 10.000, thực nhận bị chặn bởi mức nạp TB và có ba cảnh báo. */
export function evaluateFixedGoalPlan(params: {
  target: number;
  currentGoalBalance: number;
  initTransfer: number;
  monthlyFeed: number;
  averageParentFeed: number;
  today: string;
  deadline: string;
}): FixedGoalPlanEvaluation {
  const remaining = Math.max(
    0,
    params.target - params.currentGoalBalance - params.initTransfer,
  );
  const months = monthsUntilDeadline(params.today, params.deadline);
  if (months === null) {
    if (remaining === 0)
      return { kind: "reached", deadlinePassed: false, warning: null };
    return {
      kind: "overdue",
      deadlinePassed: true,
      warning: `Đã quá hạn ${params.deadline.slice(8, 10)}/${params.deadline.slice(5, 7)}/${params.deadline.slice(0, 4)} — còn thiếu ${vnd(remaining)}.`,
    };
  }

  const suggestedMonthly = Math.ceil(remaining / months / 10_000) * 10_000;
  const effectiveMonthly = Math.min(
    Math.max(0, params.monthlyFeed),
    Math.max(0, params.averageParentFeed),
  );
  const monthsToFinish =
    effectiveMonthly > 0
      ? Math.ceil(remaining / effectiveMonthly)
      : Number.MAX_SAFE_INTEGER;
  const finishMonth = addMonthsToDate(params.today, monthsToFinish);
  const monthsEarly = months - monthsToFinish;
  const overAverage = params.monthlyFeed > params.averageParentFeed;
  const keepPerMonth = Math.max(
    0,
    params.averageParentFeed - params.monthlyFeed,
  );
  const lowKeep =
    params.averageParentFeed > 0 &&
    keepPerMonth < params.averageParentFeed * 0.2;
  const missesDeadline = monthsEarly < 0;
  const warning = overAverage
    ? "Số mỗi tháng lớn hơn mức nạp TB; tháng thiếu mục tiêu nhận ít hơn, không bù tháng sau."
    : lowKeep
      ? "Hũ mẹ còn dưới 20% mức nạp TB để chi như thường."
      : missesDeadline
        ? `Không kịp hạn ${formatMonthYear(params.deadline)} — cần ≥ ${vnd(suggestedMonthly)}/tháng.`
        : null;
  return {
    kind: "active",
    suggestedMonthly,
    effectiveMonthly,
    monthsToFinish,
    finishMonth,
    monthsEarly,
    overAverage,
    lowKeep,
    missesDeadline,
    deadlinePassed: false,
    keepPerMonth,
    warning,
  };
}
