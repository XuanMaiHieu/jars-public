/** Dữ liệu tối thiểu để tính các kỳ của một hũ mục tiêu. */
export interface GoalCycleInput {
  target: number;
  deadline: string;
  renewMonths: number | null;
  cycleStart: string;
  status: string;
  balance: number;
  spends: readonly GoalCycleSpend[];
  skips: readonly GoalCycleSkip[];
}

export interface GoalCycleSpend {
  id: string;
  /** ISO 8601 có giờ; dùng để xếp thứ tự chi ổn định. */
  occurredAt: string;
  /** Ngày Việt Nam của occurredAt; dùng để xác định kỳ. */
  date: string;
  amount: number;
}

export interface GoalCycleSkip {
  cycleStart: string;
  cycleDeadline: string;
}

export interface GoalCycle {
  index: number;
  start: string;
  deadline: string;
}

export interface GoalCycleLine {
  index: number;
  deadline: string;
  skipped: boolean;
  spentCapped: number;
  spentExcess: number;
  prepaid: number;
  savedAllocated: number;
  missing: number;
}

export interface GoalCycleSummary {
  currentIndex: number;
  highestIndex: number;
  needed: number;
  spent: number;
  progress: number;
  missing: number;
  excessBalance: number;
  priorityDeadline: string;
  cycles: GoalCycleLine[];
}

export type GoalEffectiveStatus =
  | "closed"
  | "overdue-unspent"
  | "needs-topup"
  | "spent-done"
  | "enough-for-cycle"
  | "saving";

export interface GoalStatusResult {
  status: GoalEffectiveStatus;
  hasExcess: boolean;
}

export interface GoalCycleResetInput extends GoalCycleInput {
  today: string;
  /** `undefined` nghĩa là chỉ sửa target/N, giữ hạn kỳ K theo lịch cũ. */
  newDeadline?: string;
}

export type GoalCycleResetResult =
  | {
      ok: true;
      cycleStart: string;
      deadline: string;
      droppedOverdueCycles: GoalCycleLine[];
    }
  | {
      ok: false;
      reason: "deadline-before-today" | "deadline-before-cycle-start";
    };
