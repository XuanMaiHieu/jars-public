import { describe, expect, it } from "vitest";
import {
  evaluateFixedGoalPlan,
  resolveGoalFixedMonthlyFeed,
} from "./jar-goal-fixed-logic";

describe("jar-goal-fixed-logic", () => {
  it("ADR 23: làm tròn gợi ý 10.000 và cảnh báo khi số cố định vượt mức nạp TB", () => {
    const ev = evaluateFixedGoalPlan({
      target: 8_000_000,
      currentGoalBalance: 0,
      initTransfer: 0,
      monthlyFeed: 2_000_000,
      averageParentFeed: 1_450_000,
      today: "2026-12-01",
      deadline: "2027-12-01",
    });
    if (ev.kind !== "active") throw new Error("Expected active plan");
    expect(ev.suggestedMonthly).toBe(670_000);
    expect(ev.effectiveMonthly).toBe(1_450_000);
    expect(ev.monthsToFinish).toBe(6);
    expect(ev.finishMonth).toBe("2027-06-01");
    expect(ev.overAverage).toBe(true);
    expect(ev.lowKeep).toBe(true);
  });

  it("dùng tháng có xét ngày để gợi ý và cảnh báo trễ hạn", () => {
    const ev = evaluateFixedGoalPlan({
      target: 5_000_000,
      currentGoalBalance: 0,
      initTransfer: 0,
      monthlyFeed: 800_000,
      averageParentFeed: 1_000_000,
      today: "2026-12-20",
      deadline: "2027-06-01",
    });
    if (ev.kind !== "active") throw new Error("Expected active plan");
    expect(ev.suggestedMonthly).toBe(1_000_000);
    expect(ev.monthsEarly).toBe(-2);
    expect(ev.missesDeadline).toBe(true);
    expect(ev.warning).toBe("Không kịp hạn 06/2027 — cần ≥ 1.000.000/tháng.");
  });

  it("cảnh báo hạn hôm nay hoặc đã qua khi còn thiếu, nhưng không khi đã đủ", () => {
    const today = evaluateFixedGoalPlan({
      target: 5_000_000,
      currentGoalBalance: 4_000_000,
      initTransfer: 0,
      monthlyFeed: 1_000_000,
      averageParentFeed: 1_000_000,
      today: "2026-12-02",
      deadline: "2026-12-02",
    });
    expect(today.kind).toBe("overdue");
    expect(today.deadlinePassed).toBe(true);
    expect(today.warning).toBe("Đã quá hạn 02/12/2026 — còn thiếu 1.000.000.");
    expect("suggestedMonthly" in today).toBe(false);

    const reached = evaluateFixedGoalPlan({
      target: 5_000_000,
      currentGoalBalance: 5_000_000,
      initTransfer: 0,
      monthlyFeed: 1_000_000,
      averageParentFeed: 1_000_000,
      today: "2026-12-02",
      deadline: "2026-12-01",
    });
    expect(reached).toEqual({
      kind: "reached",
      deadlinePassed: false,
      warning: null,
    });
  });

  it("lưu số tách cố định vừa nhập dù mục tiêu đã quá hạn", () => {
    const overdue = evaluateFixedGoalPlan({
      target: 5_000_000,
      currentGoalBalance: 4_000_000,
      initTransfer: 0,
      monthlyFeed: 1_500_000,
      averageParentFeed: 1_000_000,
      today: "2026-12-02",
      deadline: "2026-12-02",
    });
    expect(overdue.kind).toBe("overdue");
    expect(resolveGoalFixedMonthlyFeed(1_500_000)).toBe(1_500_000);
  });
});
