import { type JarView, nowIso, toVnIso } from "@jars/core";
import { legacyGoalStatus } from "./goal-card-legacy-status-logic";
import {
  type GoalCycleAction,
  goalCycleCardDisplay,
} from "./jar-goal-cycle-logic";
import { shortVnd, vnd } from "./jar-shared";

export type GoalCardTone = "ok" | "warn" | "muted" | "normal";

export interface GoalCardModel {
  id: string;
  parentId: string | null;
  parentName: string;
  parentIcon: string | null;
  parentColor: string | null;
  name: string;
  icon: string | null;
  color: string | null;
  balanceText: string;
  targetText: string;
  rawBalance: number;
  totalSpent: number;
  pct: number;
  statusLine: string;
  tone: GoalCardTone;
  statusIcon: string;
  isRecurring: boolean;
  actions: GoalCycleAction[];
  excessNote: string | null;
  firstOverdueIndex: number | null;
  overdueIndices: number[];
  late: boolean;
  reached: boolean;
  ariaLabel: string;
}

const CYCLE_TONE: Record<
  NonNullable<JarView["progress"]>["cycles"] extends infer C
    ? C extends { effectiveStatus: infer S }
      ? S & string
      : never
    : never,
  { tone: GoalCardTone; icon: string }
> = {
  closed: { tone: "muted", icon: "inventory_2" },
  "overdue-unspent": { tone: "warn", icon: "schedule" },
  "needs-topup": { tone: "warn", icon: "south_west" },
  "spent-done": { tone: "ok", icon: "task_alt" },
  "enough-for-cycle": { tone: "ok", icon: "check_circle" },
  saving: { tone: "normal", icon: "check_circle" },
};

/** Thu gọn danh sách mục tiêu dưới hũ mẹ khi có hơn 2 mục tiêu. */
export function collapseChildGoals<T>(
  goals: readonly T[],
  expanded: boolean,
): { visible: T[]; hiddenCount: number; moreLabel: string | null } {
  if (expanded || goals.length <= 2) {
    return { visible: [...goals], hiddenCount: 0, moreLabel: null };
  }
  const hiddenCount = goals.length - 2;
  return {
    visible: goals.slice(0, 2),
    hiddenCount,
    moreLabel: `+${hiddenCount} mục tiêu`,
  };
}

/** Dòng phụ và trạng thái thẻ mục tiêu, ưu tiên 6 bậc từ `progress.cycles`. */
export function buildGoalCardModel(
  goal: JarView,
  today = toVnIso(nowIso()).slice(0, 10),
  parentName = "hũ mẹ",
  parentVisual?: { icon: string | null; color: string | null },
): GoalCardModel {
  const target = goal.target ?? 0;
  const progress = goal.progress;
  const pct = Math.min(100, Math.max(0, progress?.pct ?? 0));
  const isRecurring = goal.renewMonths != null;

  if (progress?.cycles) {
    return buildCycleGoalCardModel({
      goal,
      cycles: progress.cycles,
      target,
      pct,
      isRecurring,
      today,
      parentName,
      parentVisual,
    });
  }
  const { statusLine, late, reached } = legacyGoalStatus({
    deadline: goal.deadline,
    feedMonthly: goal.feedMonthly ?? null,
    feedBps: goal.feedBps,
    status: goal.status,
    balance: goal.balance,
    daysToDeadline: progress?.daysToDeadline ?? 0,
    target,
    today,
  });

  return {
    id: goal.id,
    parentId: goal.parentId,
    parentName,
    parentIcon: parentVisual?.icon ?? null,
    parentColor: parentVisual?.color ?? null,
    name: goal.name,
    icon: goal.icon,
    color: goal.color,
    balanceText: shortVnd(goal.balance),
    targetText: shortVnd(target),
    rawBalance: goal.balance,
    totalSpent: goal.totalSpent ?? goal.monthSpent,
    pct,
    statusLine,
    tone: late ? "warn" : reached ? "ok" : "normal",
    statusIcon: late ? "schedule" : "check_circle",
    isRecurring,
    actions: [],
    excessNote: null,
    firstOverdueIndex: null,
    overdueIndices: [],
    late,
    reached,
    ariaLabel: `Mục tiêu ${goal.name}: ${vnd(goal.balance)} trên ${vnd(target)}`,
  };
}

function buildCycleGoalCardModel(params: {
  goal: JarView;
  cycles: NonNullable<JarView["progress"]>["cycles"] & object;
  target: number;
  pct: number;
  isRecurring: boolean;
  today: string;
  parentName: string;
  parentVisual?: { icon: string | null; color: string | null } | undefined;
}): GoalCardModel {
  const {
    goal,
    cycles,
    target,
    pct,
    isRecurring,
    today,
    parentName,
    parentVisual,
  } = params;
  const display = goalCycleCardDisplay({
    cycles,
    target,
    balance: goal.balance,
    feedMonthly: goal.feedMonthly ?? null,
    feedBps: goal.feedBps,
    today,
    parentName,
  });
  const style = CYCLE_TONE[cycles.effectiveStatus];
  return {
    id: goal.id,
    parentId: goal.parentId,
    parentName,
    parentIcon: parentVisual?.icon ?? null,
    parentColor: parentVisual?.color ?? null,
    name: goal.name,
    icon: goal.icon,
    color: goal.color,
    balanceText: shortVnd(goal.balance),
    targetText: shortVnd(target),
    rawBalance: goal.balance,
    totalSpent: goal.totalSpent ?? goal.monthSpent,
    pct,
    statusLine: display.statusLine,
    tone: style.tone,
    statusIcon: style.icon,
    isRecurring,
    actions: display.actions,
    excessNote: display.excessNote,
    firstOverdueIndex: cycles.overdueCycles[0]?.index ?? null,
    overdueIndices: cycles.overdueCycles.map((c) => c.index),
    late:
      cycles.effectiveStatus === "overdue-unspent" ||
      cycles.effectiveStatus === "needs-topup",
    reached:
      cycles.effectiveStatus === "spent-done" ||
      cycles.effectiveStatus === "enough-for-cycle",
    ariaLabel: `Mục tiêu ${goal.name}: ${vnd(goal.balance)} trên ${vnd(target)}`,
  };
}
