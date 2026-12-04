import {
  type GoalCycleLine,
  type GoalCyclesView,
  monthsUntilDeadline,
} from "@jars/core";
import {
  bpsToPercentText,
  formatMonthYear,
  shortVnd,
  toDmy,
  vnd,
} from "./jar-shared";

export type GoalCycleAction =
  | "record-spend"
  | "skip-cycle"
  | "unskip-cycle"
  | "skip-all-overdue"
  | "close"
  | "change-feed"
  | "top-up-from-parent";

export interface GoalCycleCardDisplay {
  statusLine: string;
  actions: GoalCycleAction[];
  excessNote: string | null;
}

export interface GoalCycleLineDisplay {
  index: number;
  label: string;
  detail: string;
  actions: GoalCycleAction[];
}

export interface GoalCycleDetailDisplay {
  balanceLabel: string;
  balance: string;
  spentThisCycleLabel: string;
  spentThisCycle: string;
  missingLabel: string;
  missing: string;
  missingWarn: boolean;
  needLine: string;
  currentLine: string;
  overdue: GoalCycleLineDisplay[];
  skipped: GoalCycleLineDisplay[];
  prepaid: GoalCycleLineDisplay[];
  overdueHeading: string | null;
  skipAllOverdue: boolean;
  cannotCatchUp: string | null;
  catchUpActions: GoalCycleAction[];
  excessNote: string | null;
}

export const GOAL_DETAIL_LABELS = {
  borrowTemp: "Dùng tạm",
  edit: "Sửa",
  cyclesHeading: "Các kỳ",
  collapseGoals: "Thu gọn",
} as const;

export const GOAL_ACTION_LABELS: Record<GoalCycleAction, string> = {
  "record-spend": "Ghi khoản chi",
  "skip-cycle": "Bỏ qua kỳ",
  "unskip-cycle": "Huỷ bỏ qua",
  "skip-all-overdue": "Bỏ qua tất cả kỳ quá hạn",
  close: "Đóng hũ",
  "change-feed": "Đổi mức nạp",
  "top-up-from-parent": "Bù từ …",
};

export function goalActionLabel(
  action: GoalCycleAction,
  parentName: string,
): string {
  return action === "top-up-from-parent"
    ? `Bù từ ${parentName}`
    : GOAL_ACTION_LABELS[action];
}

export function goalCycleCardDisplay(params: {
  cycles: GoalCyclesView;
  target: number;
  balance: number;
  feedMonthly: number | null;
  feedBps: number | null;
  today: string;
  parentName: string;
}): GoalCycleCardDisplay {
  const { cycles, target, balance, parentName } = params;
  const current = cycles.cycles.find(
    (line) => line.index === cycles.currentIndex,
  );
  const overdue = cycles.overdueCycles.length;
  let statusLine: string;
  let actions: GoalCycleAction[] = [];
  switch (cycles.effectiveStatus) {
    case "closed":
      statusLine = `Đã đóng · tiền còn lại về ${parentName}`;
      break;
    case "overdue-unspent":
      statusLine =
        overdue >= 2
          ? `${overdue} kỳ quá hạn`
          : `Kỳ ${formatMonthYear(cycles.overdueCycles[0]?.deadline ?? cycles.priorityDeadline)} quá hạn · chưa chi ${vnd(target - (cycles.overdueCycles[0]?.spentCapped ?? 0))}`;
      actions =
        overdue >= 2
          ? ["record-spend", "skip-all-overdue"]
          : ["record-spend", "skip-cycle"];
      break;
    case "needs-topup":
      statusLine = `Cần bù ${vnd(Math.abs(balance))} vào hũ${excessAmount(cycles) > 0 ? ` · chi dư ${vnd(excessAmount(cycles))} (không tính cho kỳ sau)` : ""}`;
      actions = ["top-up-from-parent"];
      break;
    case "spent-done":
      statusLine = `Đã chi đủ ${vnd(target)}`;
      actions = ["close"];
      break;
    case "enough-for-cycle":
      statusLine = `Đủ ${shortVnd(target)} cho kỳ ${formatMonthYear(current?.deadline ?? cycles.priorityDeadline)} — tạm ngừng nhận`;
      break;
    case "saving":
      statusLine = savingStatusLine(params);
      break;
  }
  return { statusLine, actions, excessNote: excessNote(cycles) };
}

export function goalCycleDetailDisplay(params: {
  cycles: GoalCyclesView;
  target: number;
  balance: number;
  feedMonthly: number | null;
  today: string;
}): GoalCycleDetailDisplay {
  const { cycles, target, balance, feedMonthly, today } = params;
  const current = cycles.cycles.find(
    (line) => line.index === cycles.currentIndex,
  );
  // Cảnh báo dùng hạn kỳ hiện tại, kể cả khi priorityDeadline trỏ về kỳ quá hạn.
  const deadline = current?.deadline ?? cycles.priorityDeadline;
  const months = monthsUntilDeadline(today, deadline) ?? 0;
  const overdue = cycles.overdueCycles.map((l) =>
    cycleLine(l, "overdue", target),
  );
  const cannotCatchUp =
    feedMonthly !== null && cycles.missing > feedMonthly * months
      ? catchUpWarning(feedMonthly, months)
      : null;
  return {
    balanceLabel: "Còn trong hũ",
    balance: vnd(balance),
    spentThisCycleLabel: "Đã chi kỳ này",
    spentThisCycle: vnd(current?.spentCapped ?? 0),
    missingLabel: "Còn cần dành",
    missing: vnd(cycles.missing),
    missingWarn: cycles.overdueCycles.length > 0 && cycles.missing > 0,
    needLine:
      cycles.overdueCycles.length > 0
        ? `Cần ${vnd(cycles.needed)} cho ${cycles.overdueCycles.length + 1} kỳ (gồm ${cycles.overdueCycles.length} kỳ quá hạn)`
        : `Cần ${vnd(cycles.needed)} cho kỳ này`,
    currentLine: `Kỳ ${formatMonthYear(deadline)} · hạn ${toDmy(deadline)} · còn ${months} tháng`,
    overdue,
    skipped: cycles.skippedCycles.map((l) => cycleLine(l, "skipped", target)),
    prepaid: cycles.prepaidCycles.map((l) => cycleLine(l, "prepaid", target)),
    overdueHeading: overdue.length > 0 ? `${overdue.length} kỳ quá hạn` : null,
    skipAllOverdue: overdue.length >= 2,
    cannotCatchUp,
    catchUpActions: cannotCatchUp ? ["skip-cycle", "change-feed"] : [],
    excessNote: excessNote(cycles),
  };
}

export function goalDetailFeedDisplay(params: {
  feedMonthly: number | null;
  feedBps: number | null;
  monthReceived: number | null | undefined;
}): { text: string; tone: "warn" | "muted"; emphasize: boolean } | null {
  if (params.feedMonthly != null) {
    const received = params.monthReceived ?? 0;
    return {
      text: `Tháng này ${vnd(received)} / ${vnd(params.feedMonthly)}`,
      tone: received < params.feedMonthly ? "warn" : "muted",
      emphasize: true,
    };
  }
  if (params.feedBps !== null) {
    return {
      text: `Nhận ${bpsToPercentText(params.feedBps)} mỗi lần hũ mẹ nạp`,
      tone: "muted",
      emphasize: false,
    };
  }
  return null;
}

export function goalSpendChip(params: {
  name: string;
  deadline: string;
  prepaid: boolean;
}): string {
  return params.prepaid
    ? `Chi trước cho kỳ ${formatMonthYear(params.deadline)}`
    : `Chi cho kỳ ${formatMonthYear(params.deadline)} của ${params.name}`;
}

function cycleLine(
  line: GoalCycleLine,
  kind: "overdue" | "skipped" | "prepaid",
  target: number,
): GoalCycleLineDisplay {
  const label = `Kỳ ${formatMonthYear(line.deadline)}`;
  if (kind === "overdue")
    return {
      index: line.index,
      label,
      detail: `Quá hạn · chưa chi ${vnd(target - line.spentCapped)}`,
      actions: ["record-spend", "skip-cycle"],
    };
  if (kind === "skipped")
    return {
      index: line.index,
      label,
      detail: "Đã bỏ qua",
      actions: ["unskip-cycle"],
    };
  return {
    index: line.index,
    label,
    detail: `Đã chi trước ${vnd(line.prepaid)}`,
    actions: [],
  };
}

function excessNote(cycles: GoalCyclesView): string | null {
  const excess = excessAmount(cycles);
  return excess > 0
    ? `Chi dư ${vnd(excess)} · Phần chi dư không tính cho kỳ sau`
    : null;
}

function excessAmount(cycles: GoalCyclesView): number {
  return cycles.cycles.reduce((sum, line) => sum + line.spentExcess, 0);
}

function catchUpWarning(feedMonthly: number, months: number): string {
  return `Với mức nạp hiện tại (${shortVnd(feedMonthly)}/tháng, còn ${months} tháng) sẽ không kịp — tháng nạp thiếu không được bù.`;
}

function savingStatusLine(params: {
  cycles: GoalCyclesView;
  feedMonthly: number | null;
  feedBps: number | null;
  today: string;
  parentName: string;
}): string {
  const months =
    monthsUntilDeadline(params.today, params.cycles.priorityDeadline) ?? 0;
  const feed =
    params.feedMonthly !== null
      ? `${shortVnd(params.feedMonthly)}/tháng`
      : `${bpsToPercentText(params.feedBps ?? 0)} mỗi lần nạp`;
  const catchUp =
    params.feedMonthly !== null &&
    params.cycles.missing > params.feedMonthly * months;
  return `Còn ${months} tháng · nhận ${feed} từ ${params.parentName}${catchUp ? "" : " · kịp hạn"}`;
}
