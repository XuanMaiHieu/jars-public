import type {
  InvestmentEntryListItem,
  InvestmentOverview,
  JarView,
} from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildGrowthInvestSummary,
  formatInvestmentEntrySubtitle,
  isPrimarySavingJar,
  sumLedgerHeaderTotals,
} from "./growth-invest-logic";

function makeSavingJar(
  id: string,
  sortOrder: number,
  status = "active",
): JarView {
  return {
    id,
    name: "Tăng trưởng",
    kind: "saving",
    icon: "potted_plant",
    color: "#4ADE80",
    parentId: null,
    target: null,
    deadline: null,
    startDate: "2026-11-15",
    feedBps: null,
    feedMonthly: null,
    renewMonths: null,
    status: status as JarView["status"],
    sortOrder,
    updatedAt: "2026-12-01T00:00:00+07:00",
    deletedAt: null,
    origin: "web",
    balance: 98_500_000,
    monthIn: 13_000_000,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: -30_000_000,
    children: [],
    progress: null,
  };
}

function makeOverview(
  over: Partial<InvestmentOverview> = {},
): InvestmentOverview {
  return {
    today: "2026-12-07",
    cash: 111_925_000,
    investValue: 32_400_000,
    goldValue: 24_200_000,
    silverValue: 8_200_000,
    cost: 30_000_000,
    unrealizedPnl: 2_400_000,
    realizedPnl: 0,
    totalAssets: 144_325_000,
    todayChange: 0,
    positions: [],
    ...over,
  };
}

describe("growth-invest-logic", () => {
  it("nhận diện đúng hũ tích luỹ đầu tiên theo sortOrder", () => {
    const s1 = makeSavingJar("s1", 0);
    const s2 = makeSavingJar("s2", 1);
    const closed = makeSavingJar("s0", -1, "closed");
    expect(isPrimarySavingJar(s1, [closed, s2, s1])).toBe(true);
    expect(isPrimarySavingJar(s2, [closed, s2, s1])).toBe(false);
    expect(isPrimarySavingJar(closed, [closed, s2, s1])).toBe(false);
  });

  it("trả về null khi chưa có khoản đầu tư nào", () => {
    expect(buildGrowthInvestSummary(50_000_000, undefined)).toBeNull();
    expect(
      buildGrowthInvestSummary(
        50_000_000,
        makeOverview({ investValue: 0, cost: 0, goldValue: 0, silverValue: 0 }),
      ),
    ).toBeNull();
  });

  it("tính đúng tỷ trọng, giá trị gộp và nhãn vàng·bạc", () => {
    const s = buildGrowthInvestSummary(98_500_000, makeOverview());
    expect(s).not.toBeNull();
    expect(s?.cashPct).toBe(75);
    expect(s?.investPct).toBe(25);
    expect(s?.totalWithInvest).toBe(130_900_000);
    expect(s?.assetBreakdownText).toBe("Vàng 24,2tr · Bạc 8,2tr");
    expect(s?.assetShortTags).toBe("Vàng · Bạc");
    expect(s?.costPnlText).toBe("vốn 30tr · +2,4tr");
    expect(s?.pnlTone).toBe("inc");
  });

  it("kẹp tỷ trọng về 0% tiền mặt / 100% đầu tư khi tiền mặt hũ Tăng trưởng âm hoặc 0", () => {
    const s = buildGrowthInvestSummary(-5_000_000, makeOverview());
    expect(s?.cashPct).toBe(0);
    expect(s?.investPct).toBe(100);
    expect(s?.totalWithInvest).toBe(27_400_000);
  });

  it("định dạng phụ đề đổi tài sản cho vàng (chỉ) và bạc (lượng)", () => {
    const buyGold: InvestmentEntryListItem = {
      id: "e1",
      investmentId: "inv1",
      kind: "buy",
      qtyMilli: 2000,
      amount: 16_600_000,
      occurredAt: "2026-12-06T14:20:00+07:00",
      note: null,
      updatedAt: "2026-12-06T14:20:00+07:00",
      deletedAt: null,
      origin: "web",
      investment: {
        name: "Vàng nhẫn SJC",
        product: "ring",
        provider: "phuquy",
      },
      balanceEffect: -16_600_000,
    };
    const sellSilver: InvestmentEntryListItem = {
      ...buyGold,
      id: "e2",
      kind: "sell",
      qtyMilli: 10_000,
      amount: 2_400_000,
      occurredAt: "2026-12-06T10:15:00+07:00",
      investment: {
        name: "Bạc Phú Quý",
        product: "silver_1l",
        provider: "phuquy",
      },
      balanceEffect: 2_400_000,
    };
    expect(formatInvestmentEntrySubtitle(buyGold)).toBe(
      "Tiền mặt → 2 chỉ · 14:20",
    );
    expect(formatInvestmentEntrySubtitle(sellSilver)).toBe(
      "1 lượng → tiền mặt · 10:15",
    );
    expect(
      sumLedgerHeaderTotals(
        { monthIn: 13_000_000, monthOut: 0 },
        [buyGold, sellSilver],
        "2026-12-01",
      ),
    ).toEqual({ monthIn: 15_400_000, monthOut: 16_600_000 });
  });
});
