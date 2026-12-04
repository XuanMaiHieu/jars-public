import { cycleDeadline, type GoalCyclesView } from "@jars/core";
import { toDmy } from "./jar-shared";

export type RepeatChoice =
  | "none"
  | "monthly"
  | "three"
  | "six"
  | "yearly"
  | "custom";

export const GOAL_REPEAT_COPY = {
  title: "Lặp lại",
  subtitle: "Hết kỳ tự mở kỳ mới, dành tiếp cho lần chi sau",
  cycleLabel: "Chu kỳ",
  customLabel: "Mỗi (tháng, 1–36)",
  customPlaceholder: "Ví dụ: 18",
} as const;

export const REPEAT_OPTIONS: readonly {
  choice: RepeatChoice;
  label: string;
}[] = [
  { choice: "monthly", label: "Mỗi tháng" },
  { choice: "three", label: "3 tháng" },
  { choice: "six", label: "6 tháng" },
  { choice: "yearly", label: "12 tháng" },
  { choice: "custom", label: "Tuỳ chỉnh" },
];

export function repeatChoice(months: number | null): RepeatChoice {
  if (months === null) return "none";
  if (months === 1) return "monthly";
  if (months === 3) return "three";
  if (months === 6) return "six";
  if (months === 12) return "yearly";
  return "custom";
}

export function renewMonthsFor(
  choice: RepeatChoice,
  custom: string,
):
  | { kind: "ok"; value: number }
  | { kind: "none" }
  | { kind: "error"; message: string } {
  if (choice === "none") return { kind: "none" };
  const fixed = { monthly: 1, three: 3, six: 6, yearly: 12 };
  if (choice !== "custom") return { kind: "ok", value: fixed[choice] };
  const months = Number(custom.trim());
  return /^\d+$/.test(custom.trim()) && months >= 1 && months <= 36
    ? { kind: "ok", value: months }
    : { kind: "error", message: "Chu kỳ phải từ 1 đến 36 tháng." };
}

export function repeatPreview(
  deadline: string,
  renewMonths: number | null,
  currentIndex = 0,
): string {
  const current = cycleDeadline(deadline, renewMonths, currentIndex);
  if (renewMonths === null) return `Kỳ này: tới ${toDmy(current)}`;
  const next = cycleDeadline(deadline, renewMonths, currentIndex + 1);
  return `Kỳ này: tới ${toDmy(current)} · kỳ sau tới ${toDmy(next)}`;
}

export function repeatResetWarning(params: {
  cycles: GoalCyclesView;
  targetChanged: boolean;
  deadlineChanged: boolean;
  renewMonthsChanged: boolean;
}): string | null {
  return params.cycles.overdueCycles.length > 0 &&
    (params.targetChanged ||
      params.deadlineChanged ||
      params.renewMonthsChanged)
    ? `Khi sửa: số tiền/chu kỳ mới tính từ kỳ hiện tại. ${params.cycles.overdueCycles.length} kỳ quá hạn chưa chi sẽ không còn tính.`
    : null;
}
