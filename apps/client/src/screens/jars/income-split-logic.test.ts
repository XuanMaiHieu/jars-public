import {
  type AllocationPreview,
  allocateIncome,
  type IncomeRule,
  type JarView,
} from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  inspectAllocationPreview,
  recomputeInteractiveSplit,
  SENTINEL_REMAINDER_ID,
} from "./income-split-logic";

function jar(id: string, name: string, over: Partial<JarView> = {}): JarView {
  return {
    id,
    name,
    icon: "savings",
    color: "#67D4F0",
    kind: "spend",
    parentId: null,
    startDate: "2026-11-30",
    target: null,
    deadline: null,
    feedBps: null,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-11-30T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance: 0,
    monthIn: 0,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    ...over,
  };
}

describe("income-split-logic", () => {
  it("inspects skippedJarIds and sentinel shortfall", () => {
    const preview: AllocationPreview = {
      amount: 1_000_000,
      ruleId: "r1",
      lines: [{ jarId: "ty", amount: 600_000 }],
      shortfalls: [
        { jarId: SENTINEL_REMAINDER_ID, missing: 400_000 },
        { jarId: "ty", missing: 100_000 },
      ],
      skippedJarIds: ["gone"],
      goalInputs: [],
    };
    const notices = inspectAllocationPreview(
      preview,
      new Map([["ty", jar("ty", "Thiết yếu")]]),
    );
    expect(notices.hasSkippedJars).toBe(true);
    expect(notices.sentinelShortfall).toBe(400_000);
    expect(notices.unallocatedRemainderNote).toContain("Chưa chia");
    expect(notices.totalFixedMissing).toBe(100_000);
  });

  it("recomputes remainder and goal feed when user edits a line", () => {
    const goal = jar("g1", "Đồng hồ", {
      kind: "goal",
      parentId: "ht",
      feedBps: 4300,
      target: 8_000_000,
      balance: 2_600_000,
    });
    const ht = jar("ht", "Hưởng thụ", { children: [goal] });
    const tt = jar("tt", "Tăng trưởng", { kind: "saving" });
    const rule: IncomeRule = {
      id: "r1",
      name: "Lương",
      categoryIds: ["c1"],
      lines: [
        { jarId: "ht", kind: "fixed", value: 1_400_000 },
        { jarId: "tt", kind: "remainder" },
      ],
      autoApply: false,
      sortOrder: 0,
      updatedAt: "2026-11-30T00:00:00Z",
      deletedAt: null,
      origin: "web",
    };
    const preview: AllocationPreview = {
      amount: 5_000_000,
      ruleId: "r1",
      lines: [
        { jarId: "ht", amount: 798_000 },
        { jarId: "tt", amount: 3_600_000 },
        { jarId: "g1", amount: 602_000 },
      ],
      shortfalls: [],
      goalInputs: [
        {
          jarId: "g1",
          parentId: "ht",
          feedBps: 4300,
          feedMonthly: null,
          monthReceived: 0,
          sortOrder: 0,
          target: 8_000_000,
          balance: 2_600_000,
          status: "active",
        },
      ],
    };
    const res = recomputeInteractiveSplit({
      amount: 5_000_000,
      rule,
      preview,
      openJars: [ht, tt],
      overridesByJarId: { ht: 1_000_000 },
    });
    expect(res.canApply).toBe(true);
    expect(res.totalAllocated).toBe(5_000_000);
    // Hưởng thụ nhận gross 1.000.000: 430.000 sang Đồng hồ, 570.000 giữ ở Hưởng thụ, Tăng trưởng 4.000.000
    expect(res.applyLines).toEqual([
      { jarId: "ht", amount: 570_000 },
      { jarId: "tt", amount: 4_000_000 },
      { jarId: "g1", amount: 430_000 },
    ]);
    expect(res.displayRows[0]?.note).toContain("430.000 vào Đồng hồ");
  });

  it("keeps a fixed goal in the confirmation and apply payload after an edit", () => {
    const goal = jar("g1", "Bảo hiểm", {
      kind: "goal",
      parentId: "me",
      feedMonthly: 1_000_000,
      target: 8_000_000,
      deadline: "2027-12-01",
      balance: 0,
      progress: {
        target: 8_000_000,
        remaining: 8_000_000,
        pct: 0,
        daysToDeadline: 365,
        monthReceived: 0,
        feedMonthly: 1_000_000,
      },
    });
    const me = jar("me", "Hũ mẹ", { children: [goal] });
    const du = jar("du", "Dư", { kind: "saving" });
    const rule: IncomeRule = {
      id: "r1",
      name: "Lương",
      categoryIds: ["c1"],
      autoApply: false,
      sortOrder: 0,
      updatedAt: "2026-11-30T00:00:00Z",
      deletedAt: null,
      origin: "web",
      lines: [
        { jarId: "me", kind: "fixed", value: 1_450_000 },
        { jarId: "du", kind: "remainder" },
      ],
    };
    const preview: AllocationPreview = {
      amount: 1_450_000,
      ruleId: "r1",
      lines: [
        { jarId: "me", amount: 450_000 },
        { jarId: "g1", amount: 1_000_000 },
      ],
      shortfalls: [],
      goalInputs: [
        {
          jarId: "g1",
          parentId: "me",
          feedBps: null,
          feedMonthly: 1_000_000,
          monthReceived: 0,
          deadline: "2027-12-01",
          sortOrder: 0,
          target: 8_000_000,
          balance: 0,
          status: "active",
        },
      ],
    };
    const res = recomputeInteractiveSplit({
      amount: 1_450_000,
      rule,
      preview,
      openJars: [me, du],
      overridesByJarId: { me: 1_450_000 },
    });
    expect(res.displayRows[0]?.amount).toBe(1_450_000);
    expect(res.applyLines).toEqual([
      { jarId: "me", amount: 450_000 },
      { jarId: "du", amount: 0 },
      { jarId: "g1", amount: 1_000_000 },
    ]);
  });

  it("uses core preview directly when re-splitting without manual edits", () => {
    const goal = jar("g1", "Bảo hiểm", {
      kind: "goal",
      parentId: "me",
      feedMonthly: 1_000_000,
      target: 8_000_000,
      deadline: "2027-12-01",
      balance: 600_000,
      progress: {
        target: 8_000_000,
        remaining: 7_400_000,
        pct: 7.5,
        daysToDeadline: 365,
        monthReceived: 600_000,
        feedMonthly: 1_000_000,
      },
    });
    const me = jar("me", "Hũ mẹ", { kind: "saving", children: [goal] });
    const rule: IncomeRule = {
      id: "r1",
      name: "Lương",
      categoryIds: ["c1"],
      autoApply: false,
      sortOrder: 0,
      updatedAt: "2026-11-30T00:00:00Z",
      deletedAt: null,
      origin: "web",
      lines: [{ jarId: "me", kind: "remainder" }],
    };
    const preview: AllocationPreview = {
      txId: "tx-1",
      amount: 600_000,
      ruleId: "r1",
      lines: [
        { jarId: "me", amount: 0 },
        { jarId: "g1", amount: 600_000 },
      ],
      shortfalls: [],
      goalInputs: [
        {
          jarId: "g1",
          parentId: "me",
          feedBps: null,
          feedMonthly: 1_000_000,
          monthReceived: 0,
          deadline: "2027-12-01",
          sortOrder: 0,
          target: 8_000_000,
          balance: 0,
          status: "active",
        },
      ],
    };
    const res = recomputeInteractiveSplit({
      amount: 600_000,
      rule,
      preview,
      openJars: [me],
      overridesByJarId: {},
    });
    expect(res.canApply).toBe(true);
    expect(res.totalAllocated).toBe(600_000);
    expect(res.applyLines).toEqual([
      { jarId: "me", amount: 0 },
      { jarId: "g1", amount: 600_000 },
    ]);
    expect(res.displayRows[0]?.amount).toBe(600_000);
    expect(res.displayRows[0]?.note).toContain("600.000 vào Bảo hiểm");
  });

  it("manual edit on re-split uses core goalInputs (excludes current tx from monthReceived and balance)", () => {
    const goal = jar("g1", "Bảo hiểm", {
      kind: "goal",
      parentId: "me",
      feedMonthly: 1_000_000,
      target: 8_000_000,
      deadline: "2027-12-01",
      // JarView đang chứa sẵn 600k từ chính khoản thu đang chia lại
      balance: 600_000,
      progress: {
        target: 8_000_000,
        remaining: 7_400_000,
        pct: 7.5,
        daysToDeadline: 365,
        monthReceived: 600_000,
        feedMonthly: 1_000_000,
      },
    });
    const khac = jar("khac", "Hũ khác");
    const me = jar("me", "Hũ mẹ", { kind: "saving", children: [goal] });
    const rule: IncomeRule = {
      id: "r1",
      name: "Lương",
      categoryIds: ["c1"],
      autoApply: false,
      sortOrder: 0,
      updatedAt: "2026-11-30T00:00:00Z",
      deletedAt: null,
      origin: "web",
      lines: [
        { jarId: "khac", kind: "fixed", value: 0 },
        { jarId: "me", kind: "remainder" },
      ],
    };
    const coreGoalInputs = [
      {
        jarId: "g1",
        parentId: "me",
        feedBps: null,
        feedMonthly: 1_000_000,
        monthReceived: 0,
        deadline: "2027-12-01",
        sortOrder: 0,
        target: 8_000_000,
        balance: 0,
        status: "active" as const,
      },
    ];
    const preview: AllocationPreview = {
      txId: "tx-1",
      amount: 600_000,
      ruleId: "r1",
      lines: [
        { jarId: "khac", amount: 0 },
        { jarId: "me", amount: 0 },
        { jarId: "g1", amount: 600_000 },
      ],
      shortfalls: [],
      goalInputs: coreGoalInputs,
    };

    const res = recomputeInteractiveSplit({
      amount: 600_000,
      rule,
      preview,
      openJars: [khac, me],
      overridesByJarId: { khac: 100_000 },
    });

    const expectedCore = allocateIncome(
      600_000,
      [
        { jarId: "khac", kind: "fixed", value: 100_000 },
        { jarId: "me", kind: "remainder" },
      ],
      coreGoalInputs,
    );
    expect(res.canApply).toBe(true);
    expect(res.totalAllocated).toBe(600_000);
    expect(res.applyLines.every((l) => l.amount >= 0)).toBe(true);
    expect(res.applyLines).toEqual(expectedCore.lines);
    expect(res.applyLines).toEqual([
      { jarId: "khac", amount: 100_000 },
      { jarId: "me", amount: 0 },
      { jarId: "g1", amount: 500_000 },
    ]);
  });

  it("manual edit on past-month income uses core goalInputs (respects income month quota, not current month JarView)", () => {
    const goal = jar("g1", "Bảo hiểm", {
      kind: "goal",
      parentId: "me",
      feedMonthly: 1_000_000,
      target: 8_000_000,
      deadline: "2027-12-01",
      // Đang tháng 12 nên JarView báo monthReceived = 0 dù tháng 11 đã đủ 1tr
      balance: 1_000_000,
      progress: {
        target: 8_000_000,
        remaining: 7_000_000,
        pct: 12.5,
        daysToDeadline: 365,
        monthReceived: 0,
        feedMonthly: 1_000_000,
      },
    });
    const khac = jar("khac", "Hũ khác");
    const me = jar("me", "Hũ mẹ", { kind: "saving", children: [goal] });
    const rule: IncomeRule = {
      id: "r1",
      name: "Lương",
      categoryIds: ["c1"],
      autoApply: false,
      sortOrder: 0,
      updatedAt: "2026-12-02T00:00:00Z",
      deletedAt: null,
      origin: "web",
      lines: [
        { jarId: "khac", kind: "fixed", value: 500_000 },
        { jarId: "me", kind: "remainder" },
      ],
    };
    const coreGoalInputs = [
      {
        jarId: "g1",
        parentId: "me",
        feedBps: null,
        feedMonthly: 1_000_000,
        monthReceived: 1_000_000,
        deadline: "2027-12-01",
        sortOrder: 0,
        target: 8_000_000,
        balance: 1_000_000,
        status: "active" as const,
      },
    ];
    const preview: AllocationPreview = {
      txId: "tx-nov",
      amount: 1_500_000,
      ruleId: "r1",
      lines: [
        { jarId: "khac", amount: 500_000 },
        { jarId: "me", amount: 1_000_000 },
        { jarId: "g1", amount: 0 },
      ],
      shortfalls: [],
      goalInputs: coreGoalInputs,
    };

    const res = recomputeInteractiveSplit({
      amount: 1_500_000,
      rule,
      preview,
      openJars: [khac, me],
      overridesByJarId: { khac: 200_000 },
    });

    const expectedCore = allocateIncome(
      1_500_000,
      [
        { jarId: "khac", kind: "fixed", value: 200_000 },
        { jarId: "me", kind: "remainder" },
      ],
      coreGoalInputs,
    );
    expect(res.canApply).toBe(true);
    expect(res.totalAllocated).toBe(1_500_000);
    expect(res.applyLines.every((l) => l.amount >= 0)).toBe(true);
    expect(res.applyLines).toEqual(expectedCore.lines);
    expect(res.applyLines).toEqual([
      { jarId: "khac", amount: 200_000 },
      { jarId: "me", amount: 1_300_000 },
      { jarId: "g1", amount: 0 },
    ]);
  });
});
