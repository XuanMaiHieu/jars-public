import type { JarDetail, JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildClosedGoalDetailModel,
  closedGoalsForParent,
  formatClosedGoalRowMeta,
  jarDetailSubtitle,
} from "./closed-goals-section-logic";

function makeClosedGoal(over: Partial<JarView> = {}): JarView {
  return {
    id: "g-1",
    name: "Mua quần áo",
    kind: "goal",
    icon: "checkroom",
    color: "#E74C3C",
    parentId: "p-1",
    target: 2_000_000,
    deadline: "2027-01-01",
    startDate: "2026-12-01",
    feedBps: 1000,
    feedMonthly: null,
    renewMonths: null,
    status: "closed",
    sortOrder: 1,
    updatedAt: "2026-12-06T12:00:00+07:00",
    deletedAt: null,
    origin: "web",
    balance: 0,
    monthIn: 2_000_000,
    monthSpent: 900_000,
    totalSpent: 900_000,
    totalIn: 2_000_000,
    monthOut: 2_000_000,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    ...over,
  };
}

describe("closed-goals-section-logic", () => {
  it("lọc đúng các mục tiêu đã đóng thuộc hũ mẹ", () => {
    const g1 = makeClosedGoal({ id: "g1", parentId: "ht" });
    const g2 = makeClosedGoal({ id: "g2", parentId: "ty" });
    expect(closedGoalsForParent([g1, g2], "ht").map((g) => g.id)).toEqual([
      "g1",
    ]);
  });

  it("định dạng dòng phụ cho hàng mục tiêu đã đóng có và không có tên hũ mẹ", () => {
    const g = makeClosedGoal();
    expect(formatClosedGoalRowMeta(g)).toBe("Đã chi 900.000 / 2.000.000 ₫");
    expect(formatClosedGoalRowMeta(g, "Hưởng thụ")).toBe(
      "Hưởng thụ · Đã chi 900.000 / 2.000.000 ₫",
    );
  });

  it("tính đúng số liệu tóm tắt cho mục tiêu đã đóng (đã nạp, hoàn về, còn lại)", () => {
    const detail = {
      ...makeClosedGoal(),
      categoryIds: [],
      entries: [],
      entryPeers: {},
      transactions: [],
      history: [],
    } satisfies JarDetail;
    const model = buildClosedGoalDetailModel(detail, "Hưởng thụ");
    expect(model.spent).toBe(900_000);
    expect(model.pct).toBe(45);
    expect(model.deposited).toBe(2_000_000);
    expect(model.refunded).toBe(1_100_000);
    expect(model.summaryLine).toBe(
      "Đã nạp 2.000.000 · Hoàn về Hưởng thụ 1.100.000 · Còn lại 0 ₫",
    );
  });

  it("hiển thị phụ đề phân biệt mục tiêu đã đóng trong màn chi tiết", () => {
    const detail = {
      ...makeClosedGoal(),
      categoryIds: [],
      entries: [],
      entryPeers: {},
      transactions: [],
      history: [],
    } satisfies JarDetail;
    expect(jarDetailSubtitle(detail)).toBe(
      "Mục tiêu đã đóng · bắt đầu 01/12/2026",
    );
  });
});
