import type { JarView, UnallocatedIncome } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  collectAlerts,
  goalLateAlert,
  jarAlert,
  unallocatedIncomeAlert,
} from "./alerts-logic";

function jar(over: Partial<JarView> = {}): JarView {
  return {
    id: "j1",
    name: "Thiết yếu",
    icon: "home",
    color: "#67D4F0",
    kind: "spend",
    parentId: null,
    startDate: "2027-01-01",
    target: null,
    deadline: null,
    feedBps: null,
    status: "active",
    sortOrder: 0,
    updatedAt: "2027-01-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance: 1_000_000,
    monthIn: 4_500_000,
    monthSpent: 2_000_000,
    monthOut: 2_000_000,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    ...over,
  };
}

describe("alerts-logic (jars + loans)", () => {
  it("alerts on negative jar with donor suggestion", () => {
    const neg = jar({ id: "ty", name: "Thiết yếu", balance: -185_000 });
    const dp = jar({ id: "dp", name: "Dự phòng", balance: 40_000_000 });
    const a = jarAlert(neg, [neg, dp], "2027-03-17");
    expect(a?.kind).toBe("over");
    expect(a?.act).toBe("Bù từ Dự phòng");
    expect(a?.actTarget.pathname).toBe("/hu/form");
    expect(a?.linkTarget.pathname).toBe("/hu/ty");
  });

  it("alerts on low or fast-spending jar", () => {
    const low = jar({
      balance: 400_000,
      monthIn: 4_500_000,
      monthSpent: 4_100_000,
    });
    const a = jarAlert(low, [low], "2027-03-17");
    expect(a?.kind).toBe("warn");
  });

  it("alerts on late goal and unallocated income > 3 days", () => {
    const lateGoal = jar({
      id: "g1",
      name: "Đồng hồ",
      kind: "goal",
      deadline: "2027-03-01",
      balance: 3_000_000,
      progress: {
        target: 8_000_000,
        remaining: 5_000_000,
        pct: 37.5,
        daysToDeadline: -16,
      },
    });
    expect(goalLateAlert(lateGoal, "2027-03-17")?.tag).toBe("Mục tiêu trễ hạn");

    const unalloc: UnallocatedIncome = {
      ruleId: "r1",
      transaction: {
        id: "tx1",
        occurredAt: "2027-03-10T10:00:00+07:00",
        categoryId: "c1",
        amount: 500_000,
        note: null,
        updatedAt: "2027-03-10T10:00:00Z",
        deletedAt: null,
        origin: "web",
        category: {
          name: "Chạy xe",
          type: "income",
          icon: "two_wheeler",
          color: "#6CB6FF",
        },
      },
    };
    const unallocAlert = unallocatedIncomeAlert(unalloc, "2027-03-17");
    expect(unallocAlert?.act).toBe("Chia ngay");
    expect(unallocAlert?.actTarget.pathname).toBe("/hu");
    expect(unallocAlert?.linkTarget.pathname).toBe("/hu");
    expect(unallocatedIncomeAlert(unalloc, "2027-03-12")).toBeNull();
  });

  it("collects and sorts alerts (over -> warn -> due)", () => {
    const items = collectAlerts({
      jars: [jar({ balance: -50_000 })],
      unallocatedIncome: [],
      loans: [],
      today: "2027-03-17",
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("over");
  });
});
