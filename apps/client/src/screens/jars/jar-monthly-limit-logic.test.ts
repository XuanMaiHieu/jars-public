import { describe, expect, it } from "vitest";
import { buildMonthlyLimitDisplay } from "./jar-monthly-limit-logic";

describe("buildMonthlyLimitDisplay", () => {
  it("định dạng đúng giới hạn tháng an toàn kèm chi/ngày và ghi chú vượt cố định", () => {
    const res = buildMonthlyLimitDisplay({
      month: "2026-12",
      limit: 4_000_000,
      spent: 1_350_000,
      billExcluded: 500_000,
      billOverpay: 150_000,
      remaining: 2_650_000,
      freeBalance: 5_000_000,
      spendableNow: 2_650_000,
      pct: 33.75,
      daysLeft: 23,
      perDay: 115_217,
      status: "ok",
    });
    expect(res).toEqual({
      title: "Giới hạn tháng 12",
      rightText: "Còn 2.650.000 ₫",
      rightTone: "ok",
      barPct: 33.75,
      barTone: "ok",
      metaLine: "Đã chi 1,35tr / 4tr · ~0,12tr/ngày",
      overpayNote: "Gồm 0,15tr vượt khoản cố định",
      tightBalanceNote: null,
    });
  });

  it("chuyển warn khi vượt giới hạn và báo khi tiền ngoài cố định thấp hơn giới hạn còn lại", () => {
    const tight = buildMonthlyLimitDisplay({
      month: "2026-12",
      limit: 4_000_000,
      spent: 1_000_000,
      billExcluded: 0,
      billOverpay: 0,
      remaining: 3_000_000,
      freeBalance: 1_500_000,
      spendableNow: 1_500_000,
      pct: 25,
      daysLeft: 15,
      perDay: 200_000,
      status: "ok",
    });
    expect(tight.tightBalanceNote).toBe("Tiền ngoài cố định chỉ còn 1,5tr");

    const over = buildMonthlyLimitDisplay({
      month: "2026-12",
      limit: 4_000_000,
      spent: 4_400_000,
      billExcluded: 0,
      billOverpay: 0,
      remaining: -400_000,
      freeBalance: 2_000_000,
      spendableNow: -400_000,
      pct: 110,
      daysLeft: 5,
      perDay: 0,
      status: "over",
    });
    expect(over.rightText).toBe("Vượt 400.000 ₫");
    expect(over.rightTone).toBe("warn");
    expect(over.barPct).toBe(100);
    expect(over.barTone).toBe("warn");
  });
});
