import type { JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  estimateParentMonthlyFeed,
  evaluateGoalPlan,
  resolveGoalFeedBps,
  validateGoalSubmission,
} from "./jar-goal-logic";

function parentJar(over: Partial<JarView> = {}): JarView {
  return {
    id: "ht",
    name: "Hưởng thụ",
    icon: "celebration",
    color: "#F7B267",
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
    balance: 3_620_000,
    monthIn: 1_400_000,
    monthSpent: 1_300_000,
    monthOut: 1_300_000,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    ...over,
  };
}

describe("jar-goal-logic", () => {
  it("warns without blocking when parent keeps < 50% average monthly spend", () => {
    const ev = evaluateGoalPlan({
      parentName: "Hưởng thụ",
      parentBalance: 3_620_000,
      avgParentFeed: 1_400_000,
      avgParentSpend: 1_300_000,
      siblingBps: 0,
      target: 8_000_000,
      currentGoalBalance: 0,
      initTransfer: 0,
      months: 6,
      today: "2027-02-20",
      deadline: "2027-08-20",
      customFeedBps: null,
    });
    if (ev.kind !== "active") throw new Error("Expected active plan");
    expect(ev.level).toBe("warn");
    expect(ev.keepPerMonth).toBeLessThan(1_300_000 * 0.5);
    expect(ev.fixTermMonths).not.toBeNull();

    // Cảnh báo 50% không chặn việc tạo mục tiêu (Quy ước #4)
    const err = validateGoalSubmission({
      isEdit: false,
      name: "Đồng hồ mới",
      parent: parentJar(),
      target: 8_000_000,
      deadline: "2027-08-20",
      startDate: "2027-02-20",
      feedBps: ev.effectiveBps,
      siblingBps: 0,
      initTransfer: 0,
    });
    expect(err).toBeNull();
  });

  it("cảnh báo quá hạn khi mục tiêu theo phần trăm còn thiếu", () => {
    const overdue = evaluateGoalPlan({
      parentName: "Hưởng thụ",
      parentBalance: 3_620_000,
      avgParentFeed: 1_400_000,
      avgParentSpend: 1_300_000,
      siblingBps: 0,
      target: 8_000_000,
      currentGoalBalance: 3_000_000,
      initTransfer: 0,
      months: null,
      today: "2026-12-02",
      deadline: "2026-12-02",
      customFeedBps: null,
    });
    if (overdue.kind !== "overdue") throw new Error("Expected overdue plan");
    expect(overdue.deadlinePassed).toBe(true);
    expect(overdue.overdueLine).toBe(
      "Đã quá hạn 02/12/2026 — còn thiếu 5.000.000.",
    );
    expect("fixTermMonths" in overdue).toBe(false);

    const reached = evaluateGoalPlan({
      parentName: "Hưởng thụ",
      parentBalance: 3_620_000,
      avgParentFeed: 1_400_000,
      avgParentSpend: 1_300_000,
      siblingBps: 0,
      target: 8_000_000,
      currentGoalBalance: 8_000_000,
      initTransfer: 0,
      months: null,
      today: "2026-12-02",
      deadline: "2026-12-01",
      customFeedBps: null,
    });
    expect(reached).toEqual({ kind: "reached", deadlinePassed: false });
  });

  it("lưu tỉ lệ vừa nhập khi quá hạn, nhưng giữ tỉ lệ cũ nếu để trống", () => {
    const overdue = evaluateGoalPlan({
      parentName: "Hưởng thụ",
      parentBalance: 0,
      avgParentFeed: 1_400_000,
      avgParentSpend: 0,
      siblingBps: 0,
      target: 8_000_000,
      currentGoalBalance: 3_000_000,
      initTransfer: 0,
      months: null,
      today: "2026-12-02",
      deadline: "2026-12-02",
      customFeedBps: 5000,
    });
    expect(
      resolveGoalFeedBps({
        evaluation: overdue,
        customFeedBps: 5000,
        previousFeedBps: 4300,
      }),
    ).toBe(5000);
    expect(
      resolveGoalFeedBps({
        evaluation: overdue,
        customFeedBps: null,
        previousFeedBps: 4300,
      }),
    ).toBe(4300);
    expect(
      validateGoalSubmission({
        isEdit: true,
        name: "Mục tiêu",
        parent: parentJar(),
        target: 8_000_000,
        deadline: "2026-12-02",
        startDate: "2026-11-30",
        feedBps: 5000,
        siblingBps: 6000,
        initTransfer: 0,
      }),
    ).toContain("100%");
  });

  it("chặn hũ mẹ không hợp lệ và tổng feedBps vượt 100%", () => {
    const ty = parentJar({ id: "ty", name: "Dự phòng" });
    expect(
      validateGoalSubmission({
        isEdit: false,
        name: "Mục tiêu",
        parent: ty,
        target: 5_000_000,
        deadline: "2027-08-20",
        startDate: "2027-02-20",
        feedBps: 2000,
        siblingBps: 0,
        initTransfer: 0,
      }),
    ).toContain("Hưởng thụ, Quà & Lễ, Sức khỏe, Thiết yếu hoặc Tăng trưởng");

    expect(
      validateGoalSubmission({
        isEdit: false,
        name: "Mục tiêu thứ tư",
        parent: parentJar(),
        target: 5_000_000,
        deadline: "2027-08-20",
        startDate: "2027-02-20",
        feedBps: 2000,
        siblingBps: 0,
        initTransfer: 0,
      }),
    ).toBeNull();

    expect(
      validateGoalSubmission({
        isEdit: false,
        name: "Mục tiêu",
        parent: parentJar(),
        target: 5_000_000,
        deadline: "2027-08-20",
        startDate: "2027-02-20",
        feedBps: 6000,
        siblingBps: 5000,
        initTransfer: 0,
      }),
    ).toContain("100%");
  });

  it("cho phép tạo mục tiêu từ hũ cha Sức khỏe và ước lượng feed theo công thức chia", () => {
    const sk = parentJar({
      id: "sk",
      name: "Sức khỏe",
      balance: 6_500_000,
      monthIn: 1_450_000,
      monthSpent: 450_000,
    });
    const avgFeed = estimateParentMonthlyFeed(sk, [
      {
        id: "rule-luong",
        name: "Lương IT",
        categoryIds: ["cat-luong"],
        lines: [{ jarId: "sk", kind: "fixed", value: 1_450_000 }],
        autoApply: false,
        sortOrder: 0,
        updatedAt: "2026-11-30T00:00:00Z",
        deletedAt: null,
        origin: "web",
      },
    ]);
    expect(avgFeed).toBe(1_450_000);

    const ev = evaluateGoalPlan({
      parentName: sk.name,
      parentBalance: sk.balance,
      avgParentFeed: avgFeed,
      avgParentSpend: sk.monthSpent,
      siblingBps: 0,
      target: 6_000_000,
      currentGoalBalance: 0,
      initTransfer: 0,
      months: 6,
      today: "2026-12-01",
      deadline: "2027-06-01",
      customFeedBps: null,
    });
    if (ev.kind !== "active") throw new Error("Expected active plan");
    expect(ev.effectiveBps).toBeGreaterThan(0);

    const err = validateGoalSubmission({
      isEdit: false,
      name: "Bảo hiểm sức khỏe",
      parent: sk,
      target: 6_000_000,
      deadline: "2027-06-01",
      startDate: "2026-12-01",
      feedBps: ev.effectiveBps,
      siblingBps: 0,
      initTransfer: 0,
    });
    expect(err).toBeNull();
  });
});
