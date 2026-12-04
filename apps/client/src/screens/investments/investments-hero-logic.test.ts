import type { InvestmentOverview, InvestmentView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  HIDDEN_BALANCE_TEXT,
  HIDDEN_HEADLINE_TEXT,
  HIDDEN_PNL_TEXT,
} from "../month/hide-balance-logic";
import { buildHeroCardDisplay } from "./investments-hero-logic";

function pos(overrides: Partial<InvestmentView> = {}): InvestmentView {
  return {
    id: "inv-gold",
    asset: "gold",
    product: "ring",
    provider: "phuquy",
    name: "Nhẫn tròn 999.9 · Phú Quý",
    note: null,
    sortOrder: 0,
    updatedAt: "2026-12-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    heldMilli: 10_000,
    cost: 133_300_000,
    avgCostPerChi: 13_330_000,
    avgCostPerUnit: 13_330_000,
    realizedPnl: 0,
    totalBought: 133_300_000,
    totalSold: 0,
    investNet: -133_300_000,
    price: {
      date: "2026-12-01",
      buy: 13_237_500,
      sell: 13_637_500,
      fetchedAt: "2026-12-01T07:00:00Z",
      stale: false,
    },
    noPrice: false,
    value: 132_375_000,
    unrealizedPnl: -925_000,
    unrealizedPct: (-925_000 / 133_300_000) * 100,
    todayChange: -100_000,
    entryCount: 1,
    firstAt: "2026-11-01T09:00:00+07:00",
    lastAt: "2026-11-01T09:00:00+07:00",
    ...overrides,
  };
}

function makeOverview(
  overrides: Partial<InvestmentOverview> = {},
): InvestmentOverview {
  const gold = pos();
  const silver = pos({
    id: "inv-silver",
    asset: "silver",
    product: "silver_1kg",
    provider: "ancarat",
    name: "Bạc thỏi 1 kg · Ancarat",
    cost: 141_212_452,
    value: 139_226_049,
    unrealizedPnl: -1_986_403,
    unrealizedPct: (-1_986_403 / 141_212_452) * 100,
  });
  return {
    today: "2026-12-01",
    cash: 966_435_805,
    investValue: 271_601_049,
    goldValue: 132_375_000,
    silverValue: 139_226_049,
    cost: 274_512_452,
    unrealizedPnl: -2_911_403,
    realizedPnl: 0,
    totalAssets: 1_238_036_854,
    todayChange: -200_000,
    positions: [gold, silver],
    ...overrides,
  };
}

describe("buildHeroCardDisplay", () => {
  it("hiển thị 3 phần Tiền mặt · Vàng · Bạc, số dài tới 1.000 tỷ và lãi/lỗ", () => {
    const d = buildHeroCardDisplay(makeOverview(), { hidden: false });
    expect(d.totalText).toBe("1.238.036.854");
    expect(d.totalAriaLabel).toBe("Tổng tài sản 1.238.036.854 đồng");
    expect(d.mobileTotalFontSize).toBe(30);
    expect(d.eyeLabel).toBe("Ẩn số dư");
    expect(d.eyeIcon).toBe("visibility");
    expect(d.investPnlText).toBe("Lãi/lỗ đầu tư −2.911.403");
    expect(d.investPnlColor).toBe("exp");
    expect(d.parts.map((p) => p.label)).toEqual(["Tiền mặt", "Vàng", "Bạc"]);
    expect(d.parts[0]).toMatchObject({
      valueText: "966.435.805",
      plText: null,
    });
    expect(d.parts[1]).toMatchObject({
      valueText: "132.375.000",
      plText: "−925.000 (−0,7%)",
      plColor: "exp",
    });
    expect(d.parts[2]).toMatchObject({
      valueText: "139.226.049",
      plText: "−1.986.403 (−1,4%)",
      plColor: "exp",
    });

    const trillion = buildHeroCardDisplay(
      makeOverview({
        totalAssets: 1_000_000_000_000,
        unrealizedPnl: 5_500_000,
      }),
      { hidden: false },
    );
    expect(trillion.totalText).toBe("1.000.000.000.000");
    expect(trillion.investPnlText).toBe("Lãi/lỗ đầu tư +5.500.000");
    expect(trillion.investPnlColor).toBe("inc");
  });

  it("ẩn Bạc khi không có vị thế bạc và ẩn dòng lãi/lỗ khi chưa có vị thế", () => {
    const noSilver = buildHeroCardDisplay(
      makeOverview({
        silverValue: 0,
        positions: [pos()],
        unrealizedPnl: -925_000,
      }),
      { hidden: false },
    );
    expect(noSilver.parts.map((p) => p.label)).toEqual(["Tiền mặt", "Vàng"]);

    const empty = buildHeroCardDisplay(
      makeOverview({
        investValue: 0,
        goldValue: 0,
        silverValue: 0,
        unrealizedPnl: null,
        positions: [],
        totalAssets: 50_000_000,
      }),
      { hidden: false },
    );
    expect(empty.investPnlText).toBeNull();
    expect(empty.parts.map((p) => p.label)).toEqual(["Tiền mặt", "Vàng"]);
    expect(empty.parts[1]?.plText).toBeNull();
  });

  it("che toàn bộ số, đổi màu lãi/lỗ sang tx3 và giữ accessibilityLabel khi ẩn", () => {
    const hidden = buildHeroCardDisplay(
      makeOverview({
        unrealizedPnl: 1_200_000,
        positions: [
          pos({ unrealizedPnl: 1_200_000 }),
          pos({
            id: "inv-s",
            asset: "silver",
            noPrice: true,
            unrealizedPnl: null,
          }),
        ],
      }),
      { hidden: true },
    );
    expect(hidden.totalText).toBe(HIDDEN_HEADLINE_TEXT);
    expect(hidden.totalAriaLabel).toBe("Tổng tài sản đang ẩn");
    expect(hidden.eyeLabel).toBe("Hiện số dư");
    expect(hidden.eyeIcon).toBe("visibility_off");
    expect(hidden.investPnlText).toBe(`Lãi/lỗ đầu tư ${HIDDEN_PNL_TEXT}`);
    expect(hidden.investPnlColor).toBe("tx3");
    for (const part of hidden.parts) {
      expect(part.valueText).toBe(HIDDEN_BALANCE_TEXT);
      expect(part.plColor).toBe("tx3");
    }
    expect(hidden.parts[0]?.plText).toBeNull();
    expect(hidden.parts[1]?.plText).toBe(HIDDEN_PNL_TEXT);
    expect(hidden.parts[2]?.plText).toBe(HIDDEN_PNL_TEXT);
  });
});
