import { describe, expect, it } from "vitest";
import {
  effectiveGoalStatus,
  type GoalCycleInput,
  summarizeGoalCycles,
} from "./index";

function input(overrides: Partial<GoalCycleInput> = {}): GoalCycleInput {
  return {
    target: 12_000_000,
    deadline: "2026-08-31",
    renewMonths: 12,
    cycleStart: "2025-09-01",
    status: "active",
    balance: 0,
    spends: [],
    skips: [],
    ...overrides,
  };
}

function status(overrides: Partial<GoalCycleInput>, today: string): string {
  const data = input(overrides);
  return effectiveGoalStatus(data, summarizeGoalCycles(data, today), today)
    .status;
}

describe("trạng thái kỳ mục tiêu", () => {
  it("xét đủ sáu nhánh theo thứ tự", () => {
    expect(status({ status: "closed" }, "2026-08-31")).toBe("closed");
    expect(status({}, "2027-09-01")).toBe("overdue-unspent");
    expect(status({ balance: -1 }, "2026-08-31")).toBe("needs-topup");
    expect(
      status(
        {
          renewMonths: null,
          spends: [
            {
              id: "a",
              occurredAt: "2026-01-01T09:00:00+07:00",
              date: "2026-01-01",
              amount: 12_000_000,
            },
          ],
        },
        "2026-08-31",
      ),
    ).toBe("spent-done");
    expect(status({ balance: 12_000_000 }, "2026-08-31")).toBe(
      "enough-for-cycle",
    );
    expect(status({ balance: 1 }, "2026-08-31")).toBe("saving");
  });
});
