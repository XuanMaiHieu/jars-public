import type { JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import { buildGoalCardModel, collapseChildGoals } from "./goal-card-logic";

function goal(over: Partial<JarView> = {}): JarView {
  return {
    id: "g1",
    name: "Đồng hồ mới",
    icon: null,
    color: null,
    kind: "goal",
    parentId: "p1",
    startDate: "2026-12-01",
    target: 8_000_000,
    deadline: "2027-07-31",
    feedBps: 4300,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-12-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance: 3_202_000,
    monthIn: 0,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: {
      target: 8_000_000,
      remaining: 4_798_000,
      pct: 40.025,
      daysToDeadline: 240,
    },
    ...over,
  };
}

describe("goal-card-logic", () => {
  it("hiện số tháng và nhịp nhận trên thẻ mục tiêu còn hạn", () => {
    const status = buildGoalCardModel(goal(), "2026-12-02").statusLine;
    expect(status).toContain("còn 7 tháng");
    expect(status).toContain("nhận 43% mỗi lần nạp");
  });

  it("hiện quá hạn khi monthsUntilDeadline trả null do hạn đã đến", () => {
    expect(buildGoalCardModel(goal(), "2027-07-31").statusLine).toBe("Quá hạn");
  });

  it("hiện trạng thái đã đạt mục tiêu", () => {
    const model = buildGoalCardModel(
      goal({ status: "reached", balance: 8_000_000 }),
      "2027-07-31",
    );
    expect(model.reached).toBe(true);
    expect(model.statusLine).toContain("Đã đạt mục tiêu");
  });

  it("giữ dòng không hạn cũ và không bịa còn một tháng", () => {
    const status = buildGoalCardModel(
      goal({ deadline: null, progress: null }),
      "2026-12-02",
    ).statusLine;
    expect(status).toContain("còn 0 ngày");
    expect(status).not.toContain("1 tháng");
  });

  it("hiển thị trạng thái 6 bậc từ cycles và biểu tượng lặp khi có renewMonths", () => {
    const overdue = buildGoalCardModel(
      goal({
        name: "Bảo hiểm năm",
        renewMonths: 12,
        target: 12_000_000,
        balance: 0,
        progress: {
          target: 12_000_000,
          remaining: 12_000_000,
          pct: 0,
          daysToDeadline: -10,
          cycles: {
            cycleStart: "2026-01-01",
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
          },
        },
      }),
      "2026-12-02",
      "Sức khỏe",
    );
    expect(overdue.isRecurring).toBe(true);
    expect(overdue.tone).toBe("warn");
    expect(overdue.statusLine).toBe("Kỳ 08/2026 quá hạn · chưa chi 12.000.000");
    expect(overdue.actions).toEqual(["record-spend", "skip-cycle"]);
  });

  it("thu gọn khi hũ mẹ có hơn 2 mục tiêu", () => {
    expect(collapseChildGoals([1, 2], false)).toEqual({
      visible: [1, 2],
      hiddenCount: 0,
      moreLabel: null,
    });
    expect(collapseChildGoals([1, 2, 3, 4], false)).toEqual({
      visible: [1, 2],
      hiddenCount: 2,
      moreLabel: "+2 mục tiêu",
    });
    expect(collapseChildGoals([1, 2, 3, 4], true).visible).toHaveLength(4);
  });
});
