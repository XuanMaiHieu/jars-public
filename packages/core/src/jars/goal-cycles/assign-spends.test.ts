import { describe, expect, it } from "vitest";
import { summarizeGoalCycles } from "./summarize";
import type { GoalCycleInput } from "./types";

const million = 1_000_000;

function input(overrides: Partial<GoalCycleInput> = {}): GoalCycleInput {
  return {
    target: 12 * million,
    deadline: "2026-12-31",
    renewMonths: 12,
    cycleStart: "2026-01-01",
    status: "active",
    balance: 0,
    spends: [],
    skips: [],
    ...overrides,
  };
}

describe("xếp chi kỳ mục tiêu", () => {
  it("xếp cùng ngày theo occurredAt trước id", () => {
    const result = summarizeGoalCycles(
      input({
        spends: [
          {
            id: "z",
            occurredAt: "2026-01-01T09:00:00+07:00",
            date: "2026-01-01",
            amount: 9 * million,
          },
          {
            id: "a",
            occurredAt: "2026-01-01T18:00:00+07:00",
            date: "2026-01-01",
            amount: 15 * million,
          },
        ],
      }),
      "2026-01-01",
    );
    expect(result.cycles[0]).toMatchObject({
      spentCapped: 12 * million,
      spentExcess: 12 * million,
    });
    expect(result.missing).toBe(0);
  });

  it("so thời điểm thật khi khác múi giờ (09:00 +07 trước 08:30 +06)", () => {
    const result = summarizeGoalCycles(
      input({
        spends: [
          {
            id: "a",
            occurredAt: "2026-01-01T08:30:00+06:00",
            date: "2026-01-01",
            amount: 15 * million,
          },
          {
            id: "z",
            occurredAt: "2026-01-01T09:00:00+07:00",
            date: "2026-01-01",
            amount: 9 * million,
          },
        ],
      }),
      "2026-01-01",
    );
    expect(result.cycles[0]).toMatchObject({
      spentCapped: 12 * million,
      spentExcess: 12 * million,
    });
    expect(result.missing).toBe(0);
  });

  it("chi tràn nhiều kỳ cũ, bỏ qua kỳ giữa và không chuyển chi dư", () => {
    const result = summarizeGoalCycles(
      input({
        deadline: "2026-01-31",
        renewMonths: 12,
        cycleStart: "2025-02-01",
        skips: [{ cycleStart: "2025-02-01", cycleDeadline: "2027-01-31" }],
        spends: [
          {
            id: "a",
            occurredAt: "2028-01-01T09:00:00+07:00",
            date: "2028-01-01",
            amount: 30 * million,
          },
        ],
      }),
      "2028-01-01",
    );
    expect(result.cycles.map((cycle) => cycle.skipped)).toEqual([
      false,
      true,
      false,
    ]);
    expect(result.cycles[0]?.spentCapped).toBe(12 * million);
    expect(result.cycles[2]).toMatchObject({
      spentCapped: 12 * million,
      spentExcess: 6 * million,
    });
    expect(result.missing).toBe(0);
  });
});
