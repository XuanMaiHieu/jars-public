import type { JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import { computeJarImpact, jarOverrideGoalStatus } from "./jar-impact-logic";

function jar(id: string, name: string, balance: number): JarView {
  return {
    id,
    name,
    icon: "celebration",
    color: "#F7B267",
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
    balance,
    monthIn: 0,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
  };
}

describe("jar-impact-logic", () => {
  const ht = jar("ht", "Hưởng thụ", 820_000);
  const dp = jar("dp", "Dự phòng", 41_150_000);
  const catMap = new Map([["c_nhau", "ht"]]);

  it("hiện trạng thái kỳ mục tiêu cho lựa chọn hũ, giữ trống cho hũ chi tiêu", () => {
    expect(jarOverrideGoalStatus("goal", "spent-done")).toBe("đã chi đủ");
    expect(jarOverrideGoalStatus("goal", "enough-for-cycle")).toBe(
      "đủ cho kỳ này",
    );
    expect(jarOverrideGoalStatus("spend", "spent-done")).toBeNull();
  });

  it("returns null for income transactions", () => {
    expect(
      computeJarImpact({
        jars: [ht, dp],
        categoryJarMap: catMap,
        txOverrideMap: new Map(),
        selectedOverrideJarId: undefined,
        occurredAt: "2027-03-17T20:00:00+07:00",
        categoryId: "c_nhau",
        categoryType: "income",
        amount: 200_000,
      }),
    ).toBeNull();
  });

  it("computes before -> after and negative note", () => {
    const ok = computeJarImpact({
      jars: [ht, dp],
      categoryJarMap: catMap,
      txOverrideMap: new Map(),
      selectedOverrideJarId: undefined,
      occurredAt: "2027-03-17T20:00:00+07:00",
      categoryId: "c_nhau",
      categoryType: "expense",
      amount: 200_000,
    });
    expect(ok?.before).toBe(820_000);
    expect(ok?.after).toBe(620_000);
    expect(ok?.showNegNote).toBe(false);

    const neg = computeJarImpact({
      jars: [ht, dp],
      categoryJarMap: catMap,
      txOverrideMap: new Map(),
      selectedOverrideJarId: undefined,
      occurredAt: "2027-03-17T20:00:00+07:00",
      categoryId: "c_nhau",
      categoryType: "expense",
      amount: 1_000_000,
    });
    expect(neg?.after).toBe(-180_000);
    expect(neg?.isNegativeAfter).toBe(true);
    expect(neg?.showNegNote).toBe(true);
  });

  it("supports override jar and adds back original amount when editing", () => {
    const ovr = computeJarImpact({
      jars: [ht, dp],
      categoryJarMap: catMap,
      txOverrideMap: new Map([["tx1", "dp"]]),
      selectedOverrideJarId: undefined,
      occurredAt: "2027-03-17T20:00:00+07:00",
      categoryId: "c_nhau",
      categoryType: "expense",
      amount: 500_000,
      original: {
        id: "tx1",
        amount: 300_000,
        categoryId: "c_nhau",
        categoryType: "expense",
        occurredAt: "2027-03-16T12:00:00+07:00",
      },
    });
    expect(ovr?.jarId).toBe("dp");
    expect(ovr?.isOverride).toBe(true);
    expect(ovr?.before).toBe(41_450_000);
    expect(ovr?.after).toBe(40_950_000);
  });

  it("hiện chip Chi cho kỳ … của … hoặc Chi trước cho kỳ … khi chọn hũ mục tiêu", () => {
    const goal = {
      ...ht,
      id: "g1",
      name: "Bảo hiểm năm",
      kind: "goal" as const,
      target: 12_000_000,
      deadline: "2026-08-31",
      renewMonths: 12,
      balance: 5_800_000,
      progress: {
        target: 12_000_000,
        remaining: 6_200_000,
        pct: 48,
        daysToDeadline: 90,
        cycles: {
          cycleStart: "2025-09-01",
          currentIndex: 1,
          highestIndex: 1,
          needed: 24_000_000,
          spent: 0,
          progress: 5_800_000,
          missing: 18_200_000,
          excessBalance: 0,
          priorityDeadline: "2026-08-31",
          effectiveStatus: "overdue-unspent" as const,
          hasExcess: false,
          cycles: [
            {
              index: 0,
              deadline: "2026-08-31",
              skipped: false,
              spentCapped: 0,
              spentExcess: 0,
              prepaid: 0,
              savedAllocated: 5_800_000,
              missing: 6_200_000,
            },
          ],
          overdueCycles: [],
          skippedCycles: [],
          prepaidCycles: [],
        },
      },
    };
    const unpaid = computeJarImpact({
      jars: [ht, goal],
      categoryJarMap: catMap,
      txOverrideMap: new Map(),
      selectedOverrideJarId: "g1",
      occurredAt: "2026-12-02T10:00:00+07:00",
      categoryId: null,
      categoryType: "expense",
      amount: 12_000_000,
    });
    expect(unpaid?.goalChipText).toBe("Chi cho kỳ 08/2026 của Bảo hiểm năm");

    const firstCycle = goal.progress.cycles.cycles[0];
    expect(firstCycle).toBeDefined();
    const prepaid = computeJarImpact({
      jars: [
        ht,
        {
          ...goal,
          progress: {
            ...goal.progress,
            cycles: {
              ...goal.progress.cycles,
              cycles: firstCycle
                ? [
                    {
                      ...firstCycle,
                      spentCapped: 12_000_000,
                      missing: 0,
                    },
                  ]
                : [],
            },
          },
        },
      ],
      categoryJarMap: catMap,
      txOverrideMap: new Map(),
      selectedOverrideJarId: "g1",
      occurredAt: "2026-12-02T10:00:00+07:00",
      categoryId: null,
      categoryType: "expense",
      amount: 12_000_000,
    });
    expect(prepaid?.goalChipText).toBe("Chi trước cho kỳ 08/2028");
  });

  it("đánh dấu isClosed và tắt cảnh báo âm khi giao dịch đang gắn vào mục tiêu đã đóng", () => {
    const closedGoal: JarView = {
      ...jar("g-closed", "Mua quần áo", 0),
      kind: "goal",
      status: "closed",
      target: 2_000_000,
    };
    const r = computeJarImpact({
      jars: [ht, closedGoal],
      categoryJarMap: new Map([["cat-cloth", "ht"]]),
      txOverrideMap: new Map([["tx-1", "g-closed"]]),
      selectedOverrideJarId: undefined,
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: "cat-cloth",
      categoryType: "expense",
      amount: 900_000,
      original: {
        id: "tx-1",
        amount: 900_000,
        categoryId: "cat-cloth",
        categoryType: "expense",
        occurredAt: "2026-12-06T11:48:00+07:00",
      },
    });
    expect(r?.jarId).toBe("g-closed");
    expect(r?.jarName).toBe("Mua quần áo");
    expect(r?.isClosed).toBe(true);
    expect(r?.showNegNote).toBe(false);
    expect(r?.goalChipText).toBeNull();
    expect(r?.ariaLabel).toBe(
      "Mục tiêu Mua quần áo (đã đóng). Bấm để chuyển sang hũ khác",
    );
  });

  it("hiển thị dự báo giới hạn chi tháng khi hũ có monthlyLimitStatus và ẩn khi gắn khoản cố định", () => {
    const limited: JarView = {
      ...ht,
      monthlyLimit: 4_000_000,
      monthlyLimitStatus: {
        month: "2027-01",
        limit: 4_000_000,
        spent: 1_200_000,
        billExcluded: 0,
        billOverpay: 0,
        remaining: 2_800_000,
        freeBalance: 5_000_000,
        spendableNow: 2_800_000,
        pct: 30,
        daysLeft: 10,
        perDay: 280_000,
        status: "ok",
      },
    };
    const r1 = computeJarImpact({
      jars: [limited],
      categoryJarMap: new Map([["cat-fun", "ht"]]),
      txOverrideMap: new Map(),
      selectedOverrideJarId: undefined,
      occurredAt: "2027-01-10T10:00:00+07:00",
      categoryId: "cat-fun",
      categoryType: "expense",
      amount: 3_000_000,
    });
    expect(r1?.limitLine).toBe("Giới hạn tháng 1 còn 2,8tr → vượt 0,2tr");
    expect(r1?.isOverLimitAfter).toBe(true);

    const r2 = computeJarImpact({
      jars: [limited],
      categoryJarMap: new Map([["cat-fun", "ht"]]),
      txOverrideMap: new Map(),
      selectedOverrideJarId: undefined,
      occurredAt: "2027-01-10T10:00:00+07:00",
      categoryId: "cat-fun",
      categoryType: "expense",
      amount: 500_000,
      excludeMonthlyLimit: true,
    });
    expect(r2?.limitLine).toBeNull();
    expect(r2?.isOverLimitAfter).toBe(false);
  });
});
