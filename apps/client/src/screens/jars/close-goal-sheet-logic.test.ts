import { describe, expect, it } from "vitest";
import {
  buildCloseGoalSummary,
  type CloseGoalDest,
} from "./close-goal-sheet-logic";

const huongThu: CloseGoalDest = {
  kind: "parent",
  name: "Hưởng thụ",
  icon: "celebration",
  color: "#F5B83D",
};

const unallocated: CloseGoalDest = {
  kind: "unallocated",
  name: "Chưa chia",
  icon: null,
  color: null,
};

describe("buildCloseGoalSummary", () => {
  it("mục tiêu có tiền dư: hiện đúng tổng đã nạp, đã chi và nút hoàn về hũ mẹ", () => {
    const s = buildCloseGoalSummary({
      name: "Mua quần áo",
      balance: 1_100_000,
      totalSpent: 900_000,
      dest: huongThu,
    });

    expect(s.kind).toBe("refund");
    expect(s.title).toBe("Đóng mục tiêu “Mua quần áo”");
    expect(s.heroLabel).toBe("Sẽ hoàn về hũ mẹ");
    expect(s.heroAmountText).toBe("+1.100.000 ₫");
    expect(s.depositedText).toBe("2.000.000 ₫");
    expect(s.spentText).toBe("−900.000 ₫");
    expect(s.summaryRowLabel).toBe("Hoàn về Hưởng thụ");
    expect(s.confirmLabel).toBe("Đóng & hoàn 1.100.000 ₫");
  });

  it("mục tiêu đã chi hết (balance = 0): hiện 0 đ và nút Đóng mục tiêu", () => {
    const s = buildCloseGoalSummary({
      name: "Mua quần áo",
      balance: 0,
      totalSpent: 2_000_000,
      dest: huongThu,
    });

    expect(s.kind).toBe("zero");
    expect(s.heroLabel).toBe("Không còn tiền dư để hoàn");
    expect(s.heroAmountText).toBe("0 ₫");
    expect(s.depositedText).toBe("2.000.000 ₫");
    expect(s.spentText).toBe("−2.000.000 ₫");
    expect(s.confirmLabel).toBe("Đóng mục tiêu");
  });

  it("mục tiêu chi vượt số đã nạp: gắn nhãn shortfall và nút Đóng & bù", () => {
    const s = buildCloseGoalSummary({
      name: "Mua quần áo",
      balance: -200_000,
      totalSpent: 2_200_000,
      dest: huongThu,
    });

    expect(s.kind).toBe("shortfall");
    expect(s.heroLabel).toBe("Bù phần chi vượt từ Hưởng thụ");
    expect(s.heroAmountText).toBe("−200.000 ₫");
    expect(s.depositedText).toBe("2.000.000 ₫");
    expect(s.spentText).toBe("−2.200.000 ₫");
    expect(s.summaryRowLabel).toBe("Bù từ Hưởng thụ");
    expect(s.confirmLabel).toBe("Đóng & bù 200.000 ₫");
  });

  it("mục tiêu không có hũ mẹ: đích hoàn là Chưa chia", () => {
    const s = buildCloseGoalSummary({
      name: "Quỹ riêng",
      balance: 1_100_000,
      totalSpent: 0,
      dest: unallocated,
    });

    expect(s.kind).toBe("refund");
    expect(s.heroLabel).toBe("Sẽ hoàn về Tiền chưa chia");
    expect(s.summaryRowLabel).toBe("Hoàn về Chưa chia");
  });
});
