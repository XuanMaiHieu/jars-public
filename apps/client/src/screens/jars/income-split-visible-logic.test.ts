import type { AllocationPreview, IncomeRule, JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import { recomputeInteractiveSplit } from "./income-split-logic";

const baseJar = (
  id: string,
  name: string,
  over: Partial<JarView> = {},
): JarView => ({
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
});

describe("ẩn dòng 0 đồng trong sheet chia thu nhập", () => {
  it("ẩn dòng 0 đồng ở cả chế độ theo công thức lẫn fallback", () => {
    const ty = baseJar("ty", "Thiết yếu");
    const tt = baseJar("tt", "Tăng trưởng", { kind: "saving" });
    const rule: IncomeRule = {
      id: "r1",
      name: "Thưởng",
      categoryIds: ["c1"],
      lines: [
        { jarId: "ty", kind: "fixed", value: 0 },
        { jarId: "tt", kind: "remainder" },
      ],
      autoApply: false,
      sortOrder: 0,
      updatedAt: "2026-11-30T00:00:00Z",
      deletedAt: null,
      origin: "web",
    };
    const preview: AllocationPreview = {
      amount: 1_000_000,
      ruleId: "r1",
      lines: [
        { jarId: "ty", amount: 0 },
        { jarId: "tt", amount: 1_000_000 },
      ],
      shortfalls: [],
      goalInputs: [],
    };
    const res = recomputeInteractiveSplit({
      amount: 1_000_000,
      rule,
      preview,
      openJars: [ty, tt],
      overridesByJarId: {},
    });
    expect(res.displayRows.map((r) => r.jarId)).toEqual(["tt"]);

    const fallback = recomputeInteractiveSplit({
      amount: 1_000_000,
      rule: null,
      preview,
      openJars: [ty, tt],
      overridesByJarId: {},
    });
    expect(fallback.displayRows.map((r) => r.jarId)).toEqual(["tt"]);
  });
});
