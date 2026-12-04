import { describe, expect, it } from "vitest";
import { type GoalCycleInput, resetGoalCycleAnchor } from "./index";

function input(): GoalCycleInput {
  return {
    target: 12_000_000,
    deadline: "2026-08-31",
    renewMonths: 12,
    cycleStart: "2025-09-01",
    status: "active",
    balance: 0,
    spends: [],
    skips: [],
  };
}

describe("đặt lại mốc kỳ mục tiêu", () => {
  it("giữ mốc ở K=0, chuyển đầu kỳ ở K>0 và chặn hạn cũ", () => {
    expect(
      resetGoalCycleAnchor({ ...input(), today: "2026-01-01" }),
    ).toMatchObject({
      ok: true,
      cycleStart: "2025-09-01",
      deadline: "2026-08-31",
    });
    expect(
      resetGoalCycleAnchor({ ...input(), today: "2027-08-01" }),
    ).toMatchObject({
      ok: true,
      cycleStart: "2026-09-01",
      deadline: "2027-08-31",
    });
    expect(
      resetGoalCycleAnchor({
        ...input(),
        today: "2027-08-01",
        newDeadline: "2027-07-31",
      }),
    ).toEqual({ ok: false, reason: "deadline-before-today" });
  });

  it("bỏ các kỳ quá hạn chưa chi khi đặt mốc mới", () => {
    const result = resetGoalCycleAnchor({ ...input(), today: "2029-08-01" });
    expect(result).toMatchObject({
      ok: true,
      cycleStart: "2028-09-01",
      deadline: "2029-08-31",
    });
    if (result.ok) expect(result.droppedOverdueCycles).toHaveLength(3);
  });
});
