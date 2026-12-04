import type { GoalCyclesView } from "@jars/core";
import { describe, expect, it, vi } from "vitest";
import {
  buildGoalCyclesListRows,
  executeSkipAllOverdueCycles,
  executeSkipGoalCycle,
  executeUnskipGoalCycle,
  formatOverdueCycleCardTitle,
  goalCloseDialogCopy,
  goalCycleToastMessage,
} from "./jar-goal-cycle-actions-logic";
import { goalCycleDetailDisplay } from "./jar-goal-cycle-logic";

const cycles: GoalCyclesView = {
  cycleStart: "2025-09-01",
  currentIndex: 2,
  highestIndex: 2,
  needed: 24_000_000,
  spent: 0,
  progress: 5_800_000,
  missing: 18_200_000,
  excessBalance: 0,
  priorityDeadline: "2026-08-31",
  effectiveStatus: "overdue-unspent",
  hasExcess: false,
  cycles: [
    {
      index: 1,
      deadline: "2026-08-31",
      skipped: false,
      spentCapped: 0,
      spentExcess: 0,
      prepaid: 0,
      savedAllocated: 0,
      missing: 12_000_000,
    },
    {
      index: 2,
      deadline: "2027-08-31",
      skipped: false,
      spentCapped: 0,
      spentExcess: 0,
      prepaid: 0,
      savedAllocated: 5_800_000,
      missing: 6_200_000,
    },
  ],
  overdueCycles: [
    {
      index: 1,
      deadline: "2026-08-31",
      skipped: false,
      spentCapped: 0,
      spentExcess: 0,
      prepaid: 0,
      savedAllocated: 0,
      missing: 12_000_000,
    },
  ],
  skippedCycles: [
    {
      index: 0,
      deadline: "2025-08-31",
      skipped: true,
      spentCapped: 0,
      spentExcess: 0,
      prepaid: 0,
      savedAllocated: 0,
      missing: 0,
    },
  ],
  prepaidCycles: [],
};

describe("hành động kỳ mục tiêu và danh sách Các kỳ", () => {
  it("gọi đúng skipGoalCycle, skipAllOverdue và unskipGoalCycle", async () => {
    const skipGoalCycle = vi.fn().mockResolvedValue({});
    const unskipGoalCycle = vi.fn().mockResolvedValue(undefined);

    await executeSkipGoalCycle({ skipGoalCycle }, "g1", 1);
    expect(skipGoalCycle).toHaveBeenCalledWith({ jarId: "g1", cycleIndex: 1 });

    await executeSkipAllOverdueCycles({ skipGoalCycle }, "g1", [
      { index: 0 },
      { index: 1 },
    ]);
    expect(skipGoalCycle).toHaveBeenCalledTimes(3);

    await executeUnskipGoalCycle({ unskipGoalCycle }, "g1", 0);
    expect(unskipGoalCycle).toHaveBeenCalledWith({
      jarId: "g1",
      cycleIndex: 0,
    });
  });

  it("dựng danh sách Các kỳ có kỳ sau, kỳ hiện tại, kỳ quá hạn và kỳ bỏ qua có Huỷ bỏ qua", () => {
    const detail = goalCycleDetailDisplay({
      cycles,
      target: 12_000_000,
      balance: 5_800_000,
      feedMonthly: 1_000_000,
      today: "2026-12-02",
    });
    const rows = buildGoalCyclesListRows({
      cycles,
      detail,
      target: 12_000_000,
      deadline: "2025-08-31",
      renewMonths: 12,
    });
    expect(rows.map((r) => r.label)).toEqual([
      "Kỳ 08/2028",
      "Kỳ 08/2027",
      "Kỳ 08/2026",
      "Kỳ 08/2025",
    ]);
    expect(rows[0]?.status).toBe("Kỳ sau · chưa bắt đầu");
    expect(rows[2]?.tone).toBe("warn");
    expect(rows[2]?.status).toBe("Quá hạn · chưa chi 12.000.000");
    expect(rows[3]?.canUnskip).toBe(true);
    const firstOverdue = detail.overdue[0];
    expect(firstOverdue).toBeDefined();
    if (firstOverdue) {
      expect(formatOverdueCycleCardTitle(firstOverdue)).toBe(
        "Kỳ 08/2026 · quá hạn · chưa chi 12.000.000",
      );
    }
    expect(goalCycleToastMessage({ kind: "skipped-all" })).toBe(
      "Đã bỏ qua tất cả kỳ quá hạn",
    );
    expect(goalCloseDialogCopy("Bảo hiểm").confirmLabel).toBe("Đóng mục tiêu");
  });
});
