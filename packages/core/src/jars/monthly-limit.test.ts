import { describe, expect, it } from "vitest";
import type { JarView } from "../domain/types";
import {
  evaluateJarMonthlyLimit,
  summarizeMonthlyLimits,
} from "./monthly-limit";

function makeSpendView(
  id: string,
  limit: number | null,
  spent: number,
): JarView {
  return {
    id,
    name: id,
    icon: null,
    color: null,
    kind: "spend",
    parentId: null,
    startDate: "2026-01-01",
    target: null,
    deadline: null,
    feedBps: null,
    monthlyLimit: limit,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-12-01T00:00:00.000Z",
    deletedAt: null,
    origin: "web",
    balance: 5_000_000,
    monthIn: 5_000_000,
    monthSpent: spent,
    monthOut: spent,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    monthlyLimitStatus:
      limit === null
        ? null
        : evaluateJarMonthlyLimit({
            month: "2026-12",
            todayVn: "2026-12-10",
            limit,
            monthSpent: spent,
            billExcluded: 0,
            billOverpay: 0,
            balance: 5_000_000,
            reserved: 0,
          }),
  };
}

describe("evaluateJarMonthlyLimit", () => {
  it("tính đúng số đã chi ngoài cố định, % và chi/ngày khi đang ở trạng thái an toàn", () => {
    const res = evaluateJarMonthlyLimit({
      month: "2026-12",
      todayVn: "2026-12-10",
      limit: 4_000_000,
      monthSpent: 1_850_000,
      billExcluded: 500_000,
      billOverpay: 150_000,
      balance: 8_200_000,
      reserved: 3_200_000,
    });
    expect(res.spent).toBe(1_350_000);
    expect(res.remaining).toBe(2_650_000);
    expect(res.freeBalance).toBe(5_000_000);
    expect(res.spendableNow).toBe(2_650_000);
    expect(res.billOverpay).toBe(150_000);
    expect(res.daysLeft).toBe(22);
    expect(res.perDay).toBe(120_454);
    expect(res.status).toBe("ok");
  });

  it("chuyển sang warn khi chạm mốc 80% và over khi vượt 100%", () => {
    const warn = evaluateJarMonthlyLimit({
      month: "2026-12",
      todayVn: "2026-12-20",
      limit: 4_000_000,
      monthSpent: 3_200_000,
      billExcluded: 0,
      billOverpay: 0,
      balance: 4_000_000,
      reserved: 0,
    });
    expect(warn.pct).toBe(80);
    expect(warn.status).toBe("warn");

    const over = evaluateJarMonthlyLimit({
      month: "2026-12",
      todayVn: "2026-12-31",
      limit: 4_000_000,
      monthSpent: 4_400_000,
      billExcluded: 0,
      billOverpay: 0,
      balance: 2_000_000,
      reserved: 0,
    });
    expect(over.remaining).toBe(-400_000);
    expect(over.daysLeft).toBe(1);
    expect(over.perDay).toBe(0);
    expect(over.status).toBe("over");
  });

  it("giới hạn mức có thể chi thực tế theo tiền ngoài cố định khi số dư hũ hụt", () => {
    const res = evaluateJarMonthlyLimit({
      month: "2026-12",
      todayVn: "2026-12-10",
      limit: 4_000_000,
      monthSpent: 500_000,
      billExcluded: 0,
      billOverpay: 0,
      balance: 3_500_000,
      reserved: 2_000_000,
    });
    expect(res.remaining).toBe(3_500_000);
    expect(res.freeBalance).toBe(1_500_000);
    expect(res.spendableNow).toBe(1_500_000);
  });

  it("trả daysLeft = null ở tháng cũ và trọn số ngày ở tháng tương lai", () => {
    const past = evaluateJarMonthlyLimit({
      month: "2026-11",
      todayVn: "2026-12-10",
      limit: 4_000_000,
      monthSpent: 1_000_000,
      billExcluded: 0,
      billOverpay: 0,
      balance: 4_000_000,
      reserved: 0,
    });
    expect(past.daysLeft).toBeNull();
    expect(past.perDay).toBeNull();

    const future = evaluateJarMonthlyLimit({
      month: "2027-02",
      todayVn: "2026-12-10",
      limit: 2_800_000,
      monthSpent: 0,
      billExcluded: 0,
      billOverpay: 0,
      balance: 2_800_000,
      reserved: 0,
    });
    expect(future.daysLeft).toBe(28);
    expect(future.perDay).toBe(100_000);
  });
});

describe("summarizeMonthlyLimits", () => {
  it("chỉ cộng các hũ chi tiêu có đặt giới hạn và bỏ qua hũ không giới hạn", () => {
    const summary = summarizeMonthlyLimits(
      [
        makeSpendView("thiet-yeu", 4_000_000, 1_500_000),
        makeSpendView("huong-thu", 2_000_000, 500_000),
        makeSpendView("du-phong", null, 3_000_000),
      ],
      "2026-12",
    );
    expect(summary).toEqual({
      month: "2026-12",
      jarCount: 2,
      totalLimit: 6_000_000,
      totalSpent: 2_000_000,
      totalRemaining: 4_000_000,
      pct: (2_000_000 / 6_000_000) * 100,
      status: "ok",
    });
  });

  it("trả null khi không có hũ nào đặt giới hạn tháng", () => {
    expect(
      summarizeMonthlyLimits(
        [makeSpendView("du-phong", null, 100_000)],
        "2026-12",
      ),
    ).toBeNull();
  });
});
