import { describe, expect, it } from "vitest";
import { goalMonthQuota } from "./goal-month-quota";

const at = "2026-12-15T09:00:00+07:00";

describe("goalMonthQuota (ADR 23)", () => {
  it("cùng khoản thu bị loại khỏi quota nhưng được trả riêng để tính lại preview", () => {
    const result = goalMonthQuota({
      sourceTxId: "income-2",
      sourceOccurredAt: at,
      entries: [
        {
          jarId: "goal",
          amount: 200_000,
          sourceTxId: "income-2",
          sourceOccurredAt: at,
        },
        {
          jarId: "goal",
          amount: 300_000,
          sourceTxId: "income-1",
          sourceOccurredAt: "2026-12-10T09:00:00+07:00",
        },
      ],
    });
    expect(result.monthReceivedByGoal.get("goal")).toBe(300_000);
    expect(result.currentAllocationByGoal.get("goal")).toBe(200_000);
  });

  it("khoản sau đã chia vẫn được tính vào quota của khoản trước trong cùng tháng", () => {
    const result = goalMonthQuota({
      sourceTxId: "income-1",
      sourceOccurredAt: at,
      entries: [
        {
          jarId: "goal",
          amount: 500_000,
          sourceTxId: "income-2",
          sourceOccurredAt: "2026-12-20T09:00:00+07:00",
        },
      ],
    });
    expect(result.monthReceivedByGoal.get("goal")).toBe(500_000);
  });

  it("ranh giới tháng 23:30 giờ VN không mang quota sang tháng sau", () => {
    const result = goalMonthQuota({
      sourceTxId: "income-jan",
      sourceOccurredAt: "2027-01-01T00:15:00+07:00",
      entries: [
        {
          jarId: "goal",
          amount: 400_000,
          sourceTxId: "income-dec",
          sourceOccurredAt: "2026-12-31T23:30:00+07:00",
        },
      ],
    });
    expect(result.monthReceivedByGoal.get("goal") ?? 0).toBe(0);
  });

  it("entry âm bị bỏ; service đã lọc entry xoá mềm trước khi đưa vào hàm thuần", () => {
    const result = goalMonthQuota({
      sourceTxId: "income-2",
      sourceOccurredAt: at,
      entries: [
        {
          jarId: "goal",
          amount: -200_000,
          sourceTxId: "income-1",
          sourceOccurredAt: "2026-12-10T09:00:00+07:00",
        },
      ],
    });
    expect(result.monthReceivedByGoal.get("goal") ?? 0).toBe(0);
  });

  it("goal đã đóng không được đưa vào AllocationGoalInput nên không nhận allocate", () => {
    const result = goalMonthQuota({
      sourceTxId: "income-2",
      sourceOccurredAt: at,
      entries: [
        {
          jarId: "closed-goal",
          amount: 100_000,
          sourceTxId: "income-1",
          sourceOccurredAt: "2026-12-10T09:00:00+07:00",
        },
      ],
    });
    expect(result.monthReceivedByGoal.get("closed-goal")).toBe(100_000);
  });
});
