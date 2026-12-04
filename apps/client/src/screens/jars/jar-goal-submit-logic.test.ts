import type { GoalCyclesView, JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildGoalCreateInput,
  buildGoalUpdatePatch,
  computeGoalRepeatState,
  resolveInitialGoalDeadline,
} from "./jar-goal-submit-logic";

const cycles: GoalCyclesView = {
  cycleStart: "2025-09-01",
  currentIndex: 1,
  highestIndex: 1,
  needed: 24_000_000,
  spent: 0,
  progress: 0,
  missing: 24_000_000,
  excessBalance: 0,
  priorityDeadline: "2026-08-31",
  effectiveStatus: "overdue-unspent",
  hasExcess: false,
  cycles: [],
  overdueCycles: [
    {
      index: 0,
      deadline: "2026-08-31",
      skipped: false,
      spentCapped: 0,
      spentExcess: 0,
      prepaid: 0,
      savedAllocated: 0,
      missing: 12_000_000,
    },
  ],
  skippedCycles: [],
  prepaidCycles: [],
};

const existingGoal: JarView = {
  id: "g1",
  name: "Bảo hiểm năm",
  icon: "health_and_safety",
  color: "#F4A3B4",
  kind: "goal",
  parentId: "p1",
  startDate: "2025-09-01",
  target: 12_000_000,
  deadline: "2026-08-31",
  feedBps: null,
  feedMonthly: 1_000_000,
  renewMonths: 12,
  cycleStart: "2025-09-01",
  status: "active",
  sortOrder: 0,
  updatedAt: "2026-12-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
  balance: 0,
  monthIn: 0,
  monthSpent: 0,
  monthOut: 0,
  loanNet: 0,
  investNet: 0,
  children: [],
  progress: {
    target: 12_000_000,
    remaining: 24_000_000,
    pct: 0,
    daysToDeadline: -90,
    cycles,
  },
};

describe("logic gửi form mục tiêu lặp lại", () => {
  it("bật Lặp lại gửi renewMonths khi tạo và tắt Lặp lại gửi null", () => {
    const createPayload = buildGoalCreateInput({
      name: "Bảo hiểm",
      color: "#F4A3B4",
      parentId: "p1",
      today: "2026-12-02",
      target: 12_000_000,
      deadline: "2027-08-31",
      feedBps: null,
      feedMonthly: 1_000_000,
      renewMonths: 12,
    });
    expect(createPayload.renewMonths).toBe(12);

    const disablePatch = buildGoalUpdatePatch({
      name: "Bảo hiểm",
      target: 12_000_000,
      deadline: "2027-08-31",
      deadlineChanged: false,
      feedBps: null,
      feedMonthly: 1_500_000,
      renewMonths: null,
    });
    expect(disablePatch.renewMonths).toBeNull();
    expect(disablePatch.deadline).toBeUndefined();
  });

  it("lấy hạn kỳ hiện tại và cảnh báo khi sửa làm mất kỳ quá hạn", () => {
    const initDeadline = resolveInitialGoalDeadline(existingGoal, "2026-12-02");
    expect(initDeadline).toBe("2027-08-31");

    const state = computeGoalRepeatState({
      isEdit: true,
      existing: existingGoal,
      initialDeadlineIso: initDeadline,
      deadlineIso: initDeadline,
      targetVal: 14_000_000,
      repeatChoice: "yearly",
      customMonths: "",
    });
    expect(state.renewMonths).toBe(12);
    expect(state.resetWarning).toContain("1 kỳ quá hạn chưa chi");
  });

  it("báo lỗi khi chu kỳ tuỳ chỉnh ngoài khoảng 1–36", () => {
    const state = computeGoalRepeatState({
      isEdit: false,
      initialDeadlineIso: "2027-08-31",
      deadlineIso: "2027-08-31",
      targetVal: 12_000_000,
      repeatChoice: "custom",
      customMonths: "40",
    });
    expect(state.renewMonths).toBeNull();
    expect(state.repeatError).toBe("Chu kỳ phải từ 1 đến 36 tháng.");
  });
});
