import { expect, it } from "vitest";
import { type GoalCycleSpend, summarizeGoalCycles } from "./index";

function spends(): GoalCycleSpend[] {
  return Array.from({ length: 5_000 }, (_, index) => {
    const date = new Date(Date.UTC(2021, index % 60, 1))
      .toISOString()
      .slice(0, 10);
    return {
      id: index.toString().padStart(4, "0"),
      occurredAt: `${date}T09:00:00+07:00`,
      date,
      amount: 1,
    };
  });
}

// Ngưỡng rộng để không dao động theo máy; thuật toán O(n²) sẽ mất hàng giây.
it("xếp 5.000 khoản chi qua 60 kỳ đủ nhanh (< 200 ms)", () => {
  const startedAt = performance.now();
  summarizeGoalCycles(
    {
      target: 1,
      deadline: "2021-01-31",
      renewMonths: 1,
      cycleStart: "2021-01-01",
      status: "active",
      balance: 0,
      spends: spends(),
      skips: [],
    },
    "2025-12-31",
  );
  expect(performance.now() - startedAt).toBeLessThan(200);
});
