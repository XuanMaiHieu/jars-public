import {
  cycleDeadline,
  type JarInput,
  type JarPatch,
  type JarView,
} from "@jars/core";
import {
  type RepeatChoice,
  renewMonthsFor,
  repeatPreview,
  repeatResetWarning,
} from "./jar-goal-repeat-logic";
import { addMonthsToDate } from "./jar-shared";

/** Hạn hiển thị mặc định trong form mục tiêu (ưu tiên hạn kỳ hiện tại nếu là mục tiêu lặp). */
export function resolveInitialGoalDeadline(
  existing: JarView | undefined,
  today: string,
): string {
  if (!existing?.deadline) return addMonthsToDate(today, 6);
  if (existing.renewMonths != null && existing.progress?.cycles) {
    return cycleDeadline(
      existing.deadline,
      existing.renewMonths,
      existing.progress.cycles.currentIndex,
    );
  }
  return existing.deadline;
}

/** Tính trạng thái xem trước và cảnh báo mất kỳ quá hạn khi bật/đổi Lặp lại. */
export function computeGoalRepeatState(params: {
  isEdit: boolean;
  existing?: JarView | undefined;
  initialDeadlineIso: string;
  deadlineIso: string;
  targetVal: number;
  repeatChoice: RepeatChoice;
  customMonths: string;
}): {
  renewMonths: number | null;
  repeatError: string | null;
  previewLine: string | null;
  resetWarning: string | null;
} {
  const resolved = renewMonthsFor(params.repeatChoice, params.customMonths);
  const renewMonths = resolved.kind === "ok" ? resolved.value : null;
  const repeatError = resolved.kind === "error" ? resolved.message : null;
  const previewLine =
    params.repeatChoice === "none" || renewMonths === null
      ? null
      : `${repeatPreview(params.deadlineIso, renewMonths, 0)}. Gợi ý nạp tính cho kỳ này.`;
  const cycles = params.existing?.progress?.cycles;
  const resetWarning =
    params.isEdit && cycles && params.existing
      ? repeatResetWarning({
          cycles,
          targetChanged: params.targetVal !== (params.existing.target ?? 0),
          deadlineChanged: params.deadlineIso !== params.initialDeadlineIso,
          renewMonthsChanged:
            renewMonths !== (params.existing.renewMonths ?? null),
        })
      : null;
  return { renewMonths, repeatError, previewLine, resetWarning };
}

/** Dựng payload tạo mục tiêu mới có `renewMonths`. */
export function buildGoalCreateInput(params: {
  name: string;
  color: string;
  parentId: string;
  today: string;
  target: number;
  deadline: string;
  feedBps: number | null;
  feedMonthly: number | null;
  renewMonths: number | null;
}): JarInput {
  return {
    name: params.name.trim(),
    icon: "flag",
    color: params.color,
    kind: "goal",
    parentId: params.parentId,
    startDate: params.today,
    target: params.target,
    deadline: params.deadline,
    feedBps: params.feedBps,
    feedMonthly: params.feedMonthly,
    renewMonths: params.renewMonths,
  };
}

/** Dựng patch cập nhật mục tiêu; chỉ gửi `deadline` khi người dùng thực sự đổi hạn. */
export function buildGoalUpdatePatch(params: {
  name: string;
  target: number;
  deadline: string;
  deadlineChanged: boolean;
  feedBps: number | null;
  feedMonthly: number | null;
  renewMonths: number | null;
}): JarPatch {
  return {
    name: params.name.trim(),
    target: params.target,
    ...(params.deadlineChanged ? { deadline: params.deadline } : {}),
    feedBps: params.feedBps,
    feedMonthly: params.feedMonthly,
    renewMonths: params.renewMonths,
  };
}
