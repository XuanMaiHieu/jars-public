import {
  cycleDeadline,
  type DataService,
  type GoalCycleLine,
  type GoalCyclesView,
} from "@jars/core";
import type {
  GoalCycleDetailDisplay,
  GoalCycleLineDisplay,
} from "./jar-goal-cycle-logic";
import { formatMonthYear, toDmy, vnd } from "./jar-shared";

export type GoalCycleListTone = "ok" | "warn" | "muted" | "normal";

export interface GoalCycleListRow {
  key: string;
  index: number;
  label: string;
  status: string;
  icon: string;
  tone: GoalCycleListTone;
  canUnskip: boolean;
}

export type GoalCycleToastEvent =
  | { kind: "skipped"; label?: string }
  | { kind: "skipped-all" }
  | { kind: "unskipped"; label: string }
  | { kind: "closed"; name: string };

export function goalCycleToastMessage(event: GoalCycleToastEvent): string {
  switch (event.kind) {
    case "skipped":
      return event.label ? `Đã bỏ qua ${event.label}` : "Đã bỏ qua kỳ";
    case "skipped-all":
      return "Đã bỏ qua tất cả kỳ quá hạn";
    case "unskipped":
      return `Đã huỷ bỏ qua ${event.label}`;
    case "closed":
      return `Đã đóng mục tiêu “${event.name}”`;
  }
}

export function goalCloseDialogCopy(name: string): {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
} {
  return {
    title: `Đóng mục tiêu “${name}”?`,
    description:
      "Số dư còn lại sẽ tự chuyển về hũ mẹ (hoặc Chưa chia nếu hũ mẹ đã xoá).",
    confirmLabel: "Đóng mục tiêu",
    cancelLabel: "Huỷ",
  };
}

export function formatOverdueCycleCardTitle(
  item: GoalCycleLineDisplay,
): string {
  return `${item.label} · ${item.detail.toLowerCase()}`;
}

/** Bỏ qua một kỳ của mục tiêu lặp. */
export async function executeSkipGoalCycle(
  service: Pick<DataService, "skipGoalCycle">,
  jarId: string,
  cycleIndex: number,
): Promise<void> {
  await service.skipGoalCycle({ jarId, cycleIndex });
}

/** Bỏ qua toàn bộ các kỳ quá hạn chưa chi. */
export async function executeSkipAllOverdueCycles(
  service: Pick<DataService, "skipGoalCycle">,
  jarId: string,
  overdue: readonly { index: number }[],
): Promise<void> {
  for (const item of overdue) {
    await service.skipGoalCycle({ jarId, cycleIndex: item.index });
  }
}

/** Huỷ bỏ qua một kỳ đã bỏ qua. */
export async function executeUnskipGoalCycle(
  service: Pick<DataService, "unskipGoalCycle">,
  jarId: string,
  cycleIndex: number,
): Promise<void> {
  await service.unskipGoalCycle({ jarId, cycleIndex });
}

/** Dựng danh sách "Các kỳ" từ kỳ sau → kỳ hiện tại → các kỳ trước (`V2HuMucTieuKy`). */
export function buildGoalCyclesListRows(params: {
  cycles: GoalCyclesView;
  detail: GoalCycleDetailDisplay;
  target: number;
  deadline: string | null;
  renewMonths: number | null;
}): GoalCycleListRow[] {
  const { cycles, detail, target, deadline, renewMonths } = params;
  const rows = buildUpcomingCycleRows({
    cycles,
    detail,
    deadline,
    renewMonths,
  });
  const overdueMap = new Map(detail.overdue.map((o) => [o.index, o]));
  const skippedMap = new Map(detail.skipped.map((s) => [s.index, s]));
  const lineByIndex = new Map<number, GoalCycleLine>(
    cycles.cycles.map((c) => [c.index, c]),
  );

  for (let idx = cycles.currentIndex; idx >= 0; idx -= 1) {
    const skipped = skippedMap.get(idx);
    if (skipped) {
      rows.push({
        key: `skip:${idx}`,
        index: idx,
        label: skipped.label,
        status: skipped.detail,
        icon: "block",
        tone: "muted",
        canUnskip: true,
      });
      continue;
    }
    const line = lineByIndex.get(idx);
    if (!line) continue;
    rows.push(
      buildCurrentOrPastRow({
        idx,
        currentIndex: cycles.currentIndex,
        target,
        line,
        overdueItem: overdueMap.get(idx),
      }),
    );
  }
  return rows;
}

function buildUpcomingCycleRows(params: {
  cycles: GoalCyclesView;
  detail: GoalCycleDetailDisplay;
  deadline: string | null;
  renewMonths: number | null;
}): GoalCycleListRow[] {
  const { cycles, detail, deadline, renewMonths } = params;
  if (detail.prepaid.length > 0) {
    return detail.prepaid.map((p) => ({
      key: `prepaid:${p.index}`,
      index: p.index,
      label: p.label,
      status: p.detail,
      icon: "event_available",
      tone: "ok",
      canUnskip: false,
    }));
  }
  if (renewMonths != null && deadline !== null) {
    const nextIdx = cycles.currentIndex + 1;
    const nextDeadline = cycleDeadline(deadline, renewMonths, nextIdx);
    return [
      {
        key: `next:${nextIdx}`,
        index: nextIdx,
        label: `Kỳ ${formatMonthYear(nextDeadline)}`,
        status: "Kỳ sau · chưa bắt đầu",
        icon: "event_upcoming",
        tone: "muted",
        canUnskip: false,
      },
    ];
  }
  return [];
}

function buildCurrentOrPastRow(params: {
  idx: number;
  currentIndex: number;
  target: number;
  line: GoalCycleLine;
  overdueItem: GoalCycleLineDisplay | undefined;
}): GoalCycleListRow {
  const { idx, currentIndex, target, line, overdueItem } = params;
  const label = `Kỳ ${formatMonthYear(line.deadline)}`;
  if (idx === currentIndex) {
    const done = line.spentCapped >= target || line.missing === 0;
    return {
      key: `cur:${idx}`,
      index: idx,
      label,
      status:
        line.spentCapped >= target
          ? `✓ Đã chi đủ · hạn ${toDmy(line.deadline)}`
          : done
            ? `Đủ cho kỳ này · hạn ${toDmy(line.deadline)}`
            : `Đang dành · hạn ${toDmy(line.deadline)}`,
      icon: done ? "check_circle" : "savings",
      tone: done ? "ok" : "normal",
      canUnskip: false,
    };
  }
  if (overdueItem) {
    return {
      key: `overdue:${idx}`,
      index: idx,
      label: overdueItem.label,
      status: overdueItem.detail,
      icon: "schedule",
      tone: "warn",
      canUnskip: false,
    };
  }
  return {
    key: `past:${idx}`,
    index: idx,
    label,
    status:
      line.spentExcess > 0
        ? `✓ Đã chi · dư ${vnd(line.spentExcess)}`
        : "✓ Đã chi",
    icon: "check_circle",
    tone: "ok",
    canUnskip: false,
  };
}
