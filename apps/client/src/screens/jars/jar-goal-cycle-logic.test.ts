import type { GoalCyclesView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  GOAL_ACTION_LABELS,
  goalActionLabel,
  goalCycleCardDisplay,
  goalCycleDetailDisplay,
  goalDetailFeedDisplay,
  goalSpendChip,
} from "./jar-goal-cycle-logic";

const cycle = {
  index: 0,
  deadline: "2026-08-31",
  skipped: false,
  spentCapped: 0,
  spentExcess: 0,
  prepaid: 0,
  savedAllocated: 0,
  missing: 12_000_000,
};
const base: GoalCyclesView = {
  cycleStart: "2026-01-01",
  currentIndex: 1,
  highestIndex: 1,
  needed: 36_000_000,
  spent: 0,
  progress: 0,
  missing: 36_000_000,
  excessBalance: 0,
  priorityDeadline: "2026-08-31",
  effectiveStatus: "overdue-unspent",
  hasExcess: false,
  cycles: [cycle, { ...cycle, index: 1, deadline: "2027-08-31" }],
  overdueCycles: [cycle, { ...cycle, index: 2, deadline: "2025-08-31" }],
  skippedCycles: [],
  prepaidCycles: [],
};

describe("logic kỳ mục tiêu", () => {
  it("gộp nhiều kỳ quá hạn và hiện nút bỏ qua tất cả", () => {
    const card = goalCycleCardDisplay({
      cycles: base,
      target: 12_000_000,
      balance: 0,
      feedMonthly: 1_000_000,
      feedBps: null,
      today: "2026-12-02",
      parentName: "Sức khỏe",
    });
    expect(card).toMatchObject({
      statusLine: "2 kỳ quá hạn",
      actions: ["record-spend", "skip-all-overdue"],
    });
    expect(
      goalCycleDetailDisplay({
        cycles: base,
        target: 12_000_000,
        balance: 0,
        feedMonthly: 1_000_000,
        today: "2026-12-02",
      }).skipAllOverdue,
    ).toBe(true);
    expect(
      goalCycleDetailDisplay({
        cycles: base,
        target: 12_000_000,
        balance: 0,
        feedMonthly: 1_000_000,
        today: "2026-12-02",
      }).catchUpActions,
    ).toEqual(["skip-cycle", "change-feed"]);
  });
});

describe("chi tiết kỳ mục tiêu", () => {
  it("không có kỳ quá hạn thì chỉ cần tiền kỳ này", () => {
    const detail = goalCycleDetailDisplay({
      cycles: {
        ...base,
        overdueCycles: [],
        needed: 12_000_000,
        missing: 5_000_000,
      },
      target: 12_000_000,
      balance: 7_000_000,
      feedMonthly: 1_000_000,
      today: "2026-12-02",
    });
    expect(detail.needLine).toBe("Cần 12.000.000 cho kỳ này");
  });
  it("nạp theo phần trăm không dự báo số tháng thiếu", () => {
    const detail = goalCycleDetailDisplay({
      cycles: base,
      target: 12_000_000,
      balance: 0,
      feedMonthly: null,
      today: "2026-12-02",
    });
    expect(detail.cannotCatchUp).toBeNull();
    expect(detail.catchUpActions).toEqual([]);
  });
  it("hiện ba số, kỳ hiện tại và cảnh báo mức nạp không kịp", () => {
    const detail = goalCycleDetailDisplay({
      cycles: base,
      target: 12_000_000,
      balance: 3_000_000,
      feedMonthly: 1_000_000,
      today: "2026-12-02",
    });
    expect(detail).toMatchObject({
      balanceLabel: "Còn trong hũ",
      balance: "3.000.000",
      spentThisCycleLabel: "Đã chi kỳ này",
      spentThisCycle: "0",
      missingLabel: "Còn cần dành",
      missing: "36.000.000",
      missingWarn: true,
      currentLine: "Kỳ 08/2027 · hạn 31/08/2027 · còn 8 tháng",
      needLine: "Cần 36.000.000 cho 3 kỳ (gồm 2 kỳ quá hạn)",
      cannotCatchUp:
        "Với mức nạp hiện tại (1tr/tháng, còn 8 tháng) sẽ không kịp — tháng nạp thiếu không được bù.",
    });
    expect(
      goalDetailFeedDisplay({
        feedMonthly: 1_000_000,
        feedBps: null,
        monthReceived: 400_000,
      }),
    ).toEqual({
      text: "Tháng này 400.000 / 1.000.000",
      tone: "warn",
      emphasize: true,
    });
    expect(
      goalDetailFeedDisplay({
        feedMonthly: null,
        feedBps: 1250,
        monthReceived: null,
      }),
    ).toEqual({
      text: "Nhận 12,5% mỗi lần hũ mẹ nạp",
      tone: "muted",
      emphasize: false,
    });
  });
});

const cardInput = {
  cycles: base,
  target: 12_000_000,
  balance: 0,
  feedMonthly: 1_000_000,
  feedBps: null,
  today: "2026-11-30",
  parentName: "Sức khỏe",
};

describe("nhãn và kỳ quá hạn của thẻ mục tiêu", () => {
  it("nhãn hành động mục tiêu đúng design", () => {
    expect(GOAL_ACTION_LABELS["record-spend"]).toBe("Ghi khoản chi");
    expect(GOAL_ACTION_LABELS["skip-cycle"]).toBe("Bỏ qua kỳ");
    expect(GOAL_ACTION_LABELS["skip-all-overdue"]).toBe(
      "Bỏ qua tất cả kỳ quá hạn",
    );
    expect(GOAL_ACTION_LABELS.close).toBe("Đóng hũ");
    expect(GOAL_ACTION_LABELS["change-feed"]).toBe("Đổi mức nạp");
    expect(goalActionLabel("top-up-from-parent", "Sức khỏe")).toBe(
      "Bù từ Sức khỏe",
    );
  });
  it("kỳ quá hạn chưa chi dùng số tiền đầy đủ", () => {
    expect(
      goalCycleCardDisplay({
        ...cardInput,
        cycles: { ...base, overdueCycles: [cycle] },
      }).statusLine,
    ).toBe("Kỳ 08/2026 quá hạn · chưa chi 12.000.000");
  });
  it("cần bù có nút riêng và giải thích chi dư", () => {
    const cycles = {
      ...base,
      effectiveStatus: "needs-topup" as const,
      cycles: [{ ...cycle, spentExcess: 2_000_000 }],
    };
    expect(
      goalCycleCardDisplay({ ...cardInput, balance: -2_000_000, cycles }),
    ).toMatchObject({
      statusLine:
        "Cần bù 2.000.000 vào hũ · chi dư 2.000.000 (không tính cho kỳ sau)",
      actions: ["top-up-from-parent"],
    });
  });
});

describe("trạng thái đang dành và đủ tiền của thẻ mục tiêu", () => {
  it("đang dành hiện hũ mẹ và báo kịp hạn", () => {
    const cycles = {
      ...base,
      effectiveStatus: "saving" as const,
      priorityDeadline: "2027-08-31",
      missing: 8_000_000,
    };
    expect(goalCycleCardDisplay({ ...cardInput, cycles }).statusLine).toBe(
      "Còn 9 tháng · nhận 1tr/tháng từ Sức khỏe · kịp hạn",
    );
  });
  it("đang dành theo phần trăm dùng định dạng bps", () => {
    const cycles = {
      ...base,
      effectiveStatus: "saving" as const,
      priorityDeadline: "2027-08-31",
    };
    expect(
      goalCycleCardDisplay({
        ...cardInput,
        cycles,
        feedMonthly: null,
        feedBps: 1250,
      }).statusLine,
    ).toBe("Còn 9 tháng · nhận 12,5% mỗi lần nạp từ Sức khỏe · kịp hạn");
  });
  it("đủ kỳ này thì tạm ngừng nhận", () => {
    expect(
      goalCycleCardDisplay({
        ...cardInput,
        cycles: { ...base, effectiveStatus: "enough-for-cycle" },
      }).statusLine,
    ).toBe("Đủ 12tr cho kỳ 08/2027 — tạm ngừng nhận");
  });
});

describe("trạng thái đã chi và đóng của thẻ mục tiêu", () => {
  it("đã chi đủ hiện tiền đầy đủ", () => {
    expect(
      goalCycleCardDisplay({
        ...cardInput,
        cycles: { ...base, effectiveStatus: "spent-done" },
      }).statusLine,
    ).toBe("Đã chi đủ 12.000.000");
  });
  it("đóng hũ nói rõ hũ mẹ nhận tiền", () => {
    expect(
      goalCycleCardDisplay({
        ...cardInput,
        cycles: { ...base, effectiveStatus: "closed" },
      }).statusLine,
    ).toBe("Đã đóng · tiền còn lại về Sức khỏe");
  });
});

describe("ghi chú và chip chi mục tiêu", () => {
  it("ghi chú chi dư và chip chi trước", () => {
    const cycles = { ...base, cycles: [{ ...cycle, spentExcess: 2_000_000 }] };
    expect(
      goalCycleCardDisplay({
        cycles,
        target: 12_000_000,
        balance: 0,
        feedMonthly: null,
        feedBps: 500,
        today: "2026-12-02",
        parentName: "Sức khỏe",
      }).excessNote,
    ).toBe("Chi dư 2.000.000 · Phần chi dư không tính cho kỳ sau");
    expect(
      goalSpendChip({
        name: "Bảo hiểm năm",
        deadline: "2028-08-31",
        prepaid: true,
      }),
    ).toBe("Chi trước cho kỳ 08/2028");
  });
});
