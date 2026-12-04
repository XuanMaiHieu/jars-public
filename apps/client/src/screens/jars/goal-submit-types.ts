import type { JarView } from "@jars/core";

export type GoalSubmitParams = {
  isEdit: boolean;
  editId?: string | undefined;
  existing?: JarView | undefined;
  selectedParent: JarView | null;
  name: string;
  targetVal: number;
  initVal: number;
  deadlineDmy: string;
  initialDeadlineIso: string;
  today: string;
  feedMode: "fixed" | "percent";
  effectiveFeedBps: number;
  effectiveMonthlyFeed: number;
  monthlyFeed: number;
  siblingBps: number;
  repeatError: string | null;
  renewMonths: number | null;
  setError: (msg: string | null) => void;
  onClose: () => void;
};

export type GoalSaveValues = {
  deadlineIso: string;
  feedBps: number | null;
  feedMonthly: number | null;
};
