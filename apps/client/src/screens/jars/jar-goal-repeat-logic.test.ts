import type { GoalCyclesView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  renewMonthsFor,
  repeatChoice,
  repeatPreview,
  repeatResetWarning,
} from "./jar-goal-repeat-logic";

const cycles: GoalCyclesView = {
  cycleStart: "2026-01-01",
  currentIndex: 1,
  highestIndex: 1,
  needed: 24_000_000,
  spent: 0,
  progress: 0,
  missing: 24_000_000,
  excessBalance: 0,
  priorityDeadline: "2026-08-31",
  effectiveStatus: "overdue-unspent",
  hasExcess: false,
  cycles: [],
  overdueCycles: [
    {
      index: 0,
      deadline: "2026-08-31",
      skipped: false,
      spentCapped: 0,
      spentExcess: 0,
      prepaid: 0,
      savedAllocated: 0,
      missing: 12_000_000,
    },
  ],
  skippedCycles: [],
  prepaidCycles: [],
};

describe("logic lặp mục tiêu", () => {
  it("đổi lựa chọn chu kỳ sang renewMonths và kiểm 1–36", () => {
    expect(repeatChoice(12)).toBe("yearly");
    expect(repeatChoice(7)).toBe("custom");
    expect(renewMonthsFor("custom", "36")).toEqual({ kind: "ok", value: 36 });
    expect(renewMonthsFor("custom", "37")).toEqual({
      kind: "error",
      message: "Chu kỳ phải từ 1 đến 36 tháng.",
    });
  });
  it("xem trước hạn tính từ hạn gốc, không cộng dồn ngày đã kẹp", () => {
    expect(repeatPreview("2026-01-31", 1, 1)).toBe(
      "Kỳ này: tới 28/02/2026 · kỳ sau tới 31/03/2026",
    );
  });
  it("cảnh báo khi đổi target làm mất kỳ quá hạn", () => {
    expect(
      repeatResetWarning({
        cycles,
        targetChanged: true,
        deadlineChanged: false,
        renewMonthsChanged: false,
      }),
    ).toBe(
      "Khi sửa: số tiền/chu kỳ mới tính từ kỳ hiện tại. 1 kỳ quá hạn chưa chi sẽ không còn tính.",
    );
    expect(
      repeatResetWarning({
        cycles,
        targetChanged: false,
        deadlineChanged: false,
        renewMonthsChanged: false,
      }),
    ).toBeNull();
  });
});
