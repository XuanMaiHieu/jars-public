import { describe, expect, it } from "vitest";
import {
  type GoalCycleInput,
  isCycleSkipped,
  summarizeGoalCycles,
} from "./index";

function input(overrides: Partial<GoalCycleInput> = {}): GoalCycleInput {
  return {
    target: 12_000_000,
    deadline: "2026-01-31",
    renewMonths: 12,
    cycleStart: "2026-01-01",
    status: "active",
    balance: 0,
    spends: [],
    skips: [{ cycleStart: "2026-01-01", cycleDeadline: "2026-01-31" }],
    ...overrides,
  };
}

describe("bỏ qua kỳ mục tiêu", () => {
  it("không vô hiệu skip bằng khoản chi tương lai", () => {
    const data = input({
      spends: [
        {
          id: "a",
          occurredAt: "2026-02-01T09:00:00+07:00",
          date: "2026-02-01",
          amount: 12_000_000,
        },
      ],
    });
    expect(isCycleSkipped(data, 0, "2026-01-01")).toBe(true);
    expect(summarizeGoalCycles(data, "2026-01-01").cycles[0]?.skipped).toBe(
      true,
    );
  });

  it("giữ skip kỳ cũ khi chi muộn nằm ở kỳ sau", () => {
    const result = summarizeGoalCycles(
      input({
        spends: [
          {
            id: "a",
            occurredAt: "2027-01-01T09:00:00+07:00",
            date: "2027-01-01",
            amount: 12_000_000,
          },
        ],
      }),
      "2027-01-01",
    );
    expect(result.cycles.map((cycle) => cycle.skipped)).toEqual([true, false]);
    expect(result.missing).toBe(0);
  });
});
