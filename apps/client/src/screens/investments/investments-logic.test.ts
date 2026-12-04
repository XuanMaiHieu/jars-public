import type { InvestmentOverview, InvestmentView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildOverviewHeroModel,
  buildPositionDisplay,
  formatPnlPercent,
  yesterdayPriceQueryRange,
} from "./investments-logic";

describe("yesterdayPriceQueryRange", () => {
  it("giới hạn truy vấn trong 7 ngày trước ngày giá hôm qua", () => {
    expect(yesterdayPriceQueryRange("2026-12-01")).toEqual({
      from: "2026-11-24",
      to: "2026-12-01",
    });
  });
});

const makePosition = (
  overrides: Partial<InvestmentView> = {},
): InvestmentView => ({
  id: "inv-1",
  asset: "gold",
  product: "ring",
  provider: "phuquy",
  name: "Nhẫn tròn 999.9 · Phú Quý",
  note: null,
  sortOrder: 0,
  updatedAt: "2026-12-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
  heldMilli: 4000,
  cost: 54_300_000,
  avgCostPerChi: 13_575_000,
  avgCostPerUnit: 13_575_000,
  realizedPnl: 0,
  totalBought: 54_300_000,
  totalSold: 0,
  investNet: -54_300_000,
  price: {
    date: "2026-12-01",
    buy: 13_650_000,
    sell: 14_050_000,
    fetchedAt: "2026-12-01T07:20:00Z",
    stale: false,
  },
  noPrice: false,
  value: 54_600_000,
  unrealizedPnl: 300_000,
  unrealizedPct: (300_000 / 54_300_000) * 100,
  todayChange: 400_000,
  entryCount: 3,
  firstAt: "2026-10-01T09:00:00+07:00",
  lastAt: "2026-11-15T09:00:00+07:00",
  ...overrides,
});

describe("hiển thị vị thế (noPrice, stale) & tổng tài sản", () => {
  it("noPrice hiện 'Chưa có giá' và lãi/lỗ để trống (không hiện 0)", () => {
    const d = buildPositionDisplay(
      makePosition({
        noPrice: true,
        price: null,
        unrealizedPnl: null,
        unrealizedPct: null,
        value: 54_300_000,
      }),
    );
    expect(d.buyPriceText).toBe("Chưa có giá");
    expect(d.plText).toBe("");
    expect(d.staleLabel).toBeNull();
  });

  it("stale hiện nhãn 'Giá ngày dd/MM'", () => {
    const d = buildPositionDisplay(
      makePosition({
        price: {
          date: "2026-11-28",
          buy: 13_550_000,
          sell: 13_950_000,
          fetchedAt: "2026-11-28T10:00:00Z",
          stale: true,
        },
      }),
    );
    expect(d.staleLabel).toBe("Giá ngày 28/11");
    expect(formatPnlPercent(0.552)).toBe("+0,6%");
  });

  it("hiện đúng số chỉ lẻ 0,1 cho vị thế (vd 1,1 chỉ, 4,3 chỉ)", () => {
    const d11 = buildPositionDisplay(makePosition({ heldMilli: 1100 }));
    expect(d11.heldText).toBe("1,1 chỉ");
    const d43 = buildPositionDisplay(makePosition({ heldMilli: 4300 }));
    expect(d43.heldText).toBe("4,3 chỉ");
  });

  it("buildOverviewHeroModel tính tổng tài sản và biến động hôm nay", () => {
    const overview: InvestmentOverview = {
      today: "2026-12-01",
      cash: 92_614_257,
      investValue: 54_600_000,
      cost: 54_300_000,
      unrealizedPnl: 300_000,
      realizedPnl: 0,
      totalAssets: 147_214_257,
      todayChange: 400_000,
      positions: [makePosition()],
    };
    const hero = buildOverviewHeroModel(overview);
    expect(hero.totalText).toBe("147.214.257");
    expect(hero.todayText).toBe("+400.000");
    expect(hero.todayColor).toBe("inc");
  });

  it("buildPositionDisplay & buildOverviewHeroModel hỗ trợ 3 lớp Tiền mặt / Vàng / Bạc", () => {
    const silver = makePosition({
      id: "inv-silver-1",
      asset: "silver",
      product: "silver_1kg",
      provider: "ancarat",
      name: "Bạc thỏi 1 kg · Ancarat",
      heldMilli: 266_667,
      cost: 40_949_413,
      avgCostPerChi: 153_560,
      avgCostPerUnit: 1_535_601,
      price: {
        date: "2026-12-01",
        buy: 1_478_775,
        sell: 1_535_603,
        fetchedAt: "2026-12-01T05:30:00Z",
        stale: false,
      },
      value: 39_434_049,
      unrealizedPnl: -1_515_364,
      unrealizedPct: (-1_515_364 / 40_949_413) * 100,
    });
    const d = buildPositionDisplay(silver);
    expect(d.unitLabel).toBe("lượng");
    expect(d.heldText).toBe("26,6667 lượng");
    expect(d.heldPrimaryText).toBe("1 thỏi");
    expect(d.heldSecondaryText).toBe("26,6667 lượng");
    expect(d.mobileSubText).toBe("Ancarat · 1 thỏi");
    expect(d.avgCostText).toBe("1.535.601");

    const hero = buildOverviewHeroModel({
      today: "2026-12-01",
      cash: 92_614_257,
      investValue: 94_034_049,
      goldValue: 54_600_000,
      silverValue: 39_434_049,
      cost: 95_249_413,
      unrealizedPnl: -1_215_364,
      realizedPnl: 0,
      totalAssets: 186_648_306,
      todayChange: 400_000,
      positions: [makePosition(), silver],
    });
    expect(hero.goldText).toBe("54.600.000");
    expect(hero.silverText).toBe("39.434.049");
    expect(hero.goldCount).toBe(1);
    expect(hero.silverCount).toBe(1);
    expect(hero.goldPlText).toBe("+300.000");
    expect(hero.silverPlText).toBe("−1.515.364");
    expect(hero.silverPlColor).toBe("exp");
  });
});
