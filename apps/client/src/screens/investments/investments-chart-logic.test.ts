import type {
  AssetPrice,
  InvestmentEntry,
  InvestmentSeriesPoint,
} from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildBuyPriceChartGeometry,
  buildTotalAssetsChartGeometry,
  formatAxisMoneyShort,
  niceZeroTicks,
} from "./investments-chart-logic";

describe("niceZeroTicks & formatAxisMoneyShort", () => {
  it("tính mốc trục Y đẹp bắt đầu từ 0 và định dạng gọn", () => {
    const ticks = niceZeroTicks(147_000_000);
    expect(ticks.ticks[0]).toBe(0);
    expect(ticks.max).toBeGreaterThanOrEqual(147_000_000);
    expect(formatAxisMoneyShort(0)).toBe("0");
    expect(formatAxisMoneyShort(500_000)).toBe("500k");
    expect(formatAxisMoneyShort(170_000_000)).toBe("170tr");
    expect(formatAxisMoneyShort(1_200_000_000)).toBe("1,2tỷ");
  });
});

describe("buildTotalAssetsChartGeometry", () => {
  it("sinh SVG path hợp lệ khi tất cả điểm có số dư", () => {
    const pts: InvestmentSeriesPoint[] = [
      {
        date: "2026-11-01",
        cash: 100_000_000,
        invest: 26_000_000,
        total: 126_000_000,
      },
      {
        date: "2026-11-15",
        cash: 90_000_000,
        invest: 40_000_000,
        total: 130_000_000,
      },
      {
        date: "2026-12-01",
        cash: 92_000_000,
        invest: 54_600_000,
        total: 146_600_000,
      },
    ];
    const g = buildTotalAssetsChartGeometry(pts, 330, 130);
    expect(g.hasData).toBe(true);
    expect(g.totalLinePath).toMatch(/^M/);
    expect(g.goldAreaPath).toMatch(/Z$/);
    expect(g.silverAreaPath).toBe("");
    expect(g.xStartLabel).toBe("01/11");
    expect(g.xMidLabel).toBe("15/11");
    expect(g.xEndLabel).toBe("01/12");
  });

  it("bỏ các điểm đầu có cash === null / total === null để không vẽ đoạn phẳng ở 0", () => {
    const pts: InvestmentSeriesPoint[] = [
      { date: "2026-10-01", cash: null, invest: 0, total: null },
      { date: "2026-10-15", cash: null, invest: 26_000_000, total: null },
      {
        date: "2026-11-01",
        cash: 100_000_000,
        invest: 26_000_000,
        total: 126_000_000,
      },
      {
        date: "2026-12-01",
        cash: 92_000_000,
        invest: 54_600_000,
        total: 146_600_000,
      },
    ];
    const g = buildTotalAssetsChartGeometry(pts, 330, 130);
    expect(g.hasData).toBe(true);
    // Nhãn trục x bắt đầu từ điểm đầu tiên có dữ liệu số dư
    expect(g.xStartLabel).toBe("01/11");
    expect(g.xEndLabel).toBe("01/12");
    expect(g.xMidLabel).toBe("");
    // Điểm đầu của path không nằm ở đáy 0 (plotBottom = 110)
    const firstMatch = /^M([\d.]+) ([\d.]+)/.exec(g.totalLinePath);
    expect(firstMatch).not.toBeNull();
    expect(Number(firstMatch?.[1])).toBe(0);
    expect(Number(firstMatch?.[2])).toBeLessThan(g.plotBottom - 10);
  });

  it("trả về hasData = false khi mọi điểm đều chưa có mốc số dư", () => {
    const pts: InvestmentSeriesPoint[] = [
      { date: "2026-11-01", cash: null, invest: 0, total: null },
      { date: "2026-11-02", cash: null, invest: 10_000_000, total: null },
    ];
    const g = buildTotalAssetsChartGeometry(pts, 330, 130);
    expect(g.hasData).toBe(false);
    expect(g.totalLinePath).toBe("");
  });

  it("chỉ 1 điểm hợp lệ sau các điểm null không lặp nhãn xStartLabel", () => {
    const pts: InvestmentSeriesPoint[] = [
      { date: "2026-11-01", cash: null, invest: 0, total: null },
      {
        date: "2026-12-01",
        cash: 92_000_000,
        invest: 54_600_000,
        total: 146_600_000,
      },
    ];
    const g = buildTotalAssetsChartGeometry(pts, 330, 130);
    expect(g.hasData).toBe(true);
    expect(g.xStartLabel).toBe("");
    expect(g.xEndLabel).toBe("01/12");
  });

  it("vẽ silverAreaPath khi có silverValue > 0", () => {
    const pts: InvestmentSeriesPoint[] = [
      {
        date: "2026-11-01",
        cash: 90_000_000,
        invest: 50_000_000,
        goldValue: 50_000_000,
        silverValue: 0,
        total: 140_000_000,
      },
      {
        date: "2026-12-01",
        cash: 90_000_000,
        invest: 90_000_000,
        goldValue: 50_000_000,
        silverValue: 40_000_000,
        total: 180_000_000,
      },
    ];
    const g = buildTotalAssetsChartGeometry(pts, 330, 130);
    expect(g.silverAreaPath).toBe(
      "M0.0 110.0 L330.0 91.6 L330.0 110.0 L0.0 110.0 Z",
    );
  });

  it("ẩn nhãn số tiền trục Y khi hidden = true nhưng giữ nguyên đường SVG", () => {
    const pts: InvestmentSeriesPoint[] = [
      {
        date: "2026-11-01",
        cash: 100_000_000,
        invest: 26_000_000,
        total: 126_000_000,
      },
      {
        date: "2026-12-01",
        cash: 92_000_000,
        invest: 54_600_000,
        total: 146_600_000,
      },
    ];
    const visible = buildTotalAssetsChartGeometry(pts, 330, 130);
    const hidden = buildTotalAssetsChartGeometry(pts, 330, 130, {
      hidden: true,
    });
    expect(hidden.hasData).toBe(true);
    expect(hidden.topValueLabel).toBe("");
    expect(hidden.midValueLabel).toBe("");
    expect(hidden.totalLinePath).toBe(visible.totalLinePath);
    expect(hidden.xStartLabel).toBe(visible.xStartLabel);
    expect(hidden.xEndLabel).toBe(visible.xEndLabel);
  });
});

describe("buildBuyPriceChartGeometry", () => {
  it("vẽ đường giá mua vào, đường vốn TB và chấm lần mua theo ngày VN", () => {
    const prices: AssetPrice[] = [
      {
        id: "p1",
        provider: "phuquy",
        product: "ring",
        date: "2026-11-01",
        buy: 13_000_000,
        sell: 13_400_000,
        fetchedAt: "2026-11-01T10:00:00Z",
        updatedAt: "2026-11-01T10:00:00Z",
        deletedAt: null,
        origin: "web",
      },
      {
        id: "p2",
        provider: "phuquy",
        product: "ring",
        date: "2026-12-01",
        buy: 13_650_000,
        sell: 14_050_000,
        fetchedAt: "2026-12-01T10:00:00Z",
        updatedAt: "2026-12-01T10:00:00Z",
        deletedAt: null,
        origin: "web",
      },
    ];
    const entries: InvestmentEntry[] = [
      {
        id: "e1",
        investmentId: "inv-1",
        kind: "buy",
        qtyMilli: 2000,
        amount: 26_800_000,
        // 2026-11-30T18:30:00Z = 01:30 ngày 01/12 giờ VN
        occurredAt: "2026-11-30T18:30:00.000Z",
        note: null,
        updatedAt: "2026-11-30T18:30:00Z",
        deletedAt: null,
        origin: "web",
      },
    ];
    const bg = buildBuyPriceChartGeometry(
      prices,
      entries,
      13_400_000,
      330,
      120,
    );
    expect(bg.hasData).toBe(true);
    expect(bg.linePath).toMatch(/^M/);
    expect(bg.avgY).not.toBeNull();
    expect(bg.buyDots).toHaveLength(1);
    expect(bg.buyDots[0]?.x).toBe(330);
  });
});
