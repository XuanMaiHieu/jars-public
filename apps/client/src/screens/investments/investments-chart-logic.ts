import {
  type AssetPrice,
  type InvestmentEntry,
  type InvestmentSeriesPoint,
  type InvestmentSeriesRange,
  toVnIso,
} from "@jars/core";
import { dm } from "./investments-logic";

export const RANGE_OPTIONS: readonly {
  value: InvestmentSeriesRange;
  label: string;
}[] = [
  { value: "1m", label: "1T" },
  { value: "3m", label: "3T" },
  { value: "1y", label: "1N" },
  { value: "all", label: "Tất cả" },
];

export interface NiceAxisTicks {
  max: number;
  step: number;
  ticks: number[];
}

/** Mốc trục Y đẹp bắt đầu từ 0 cho biểu đồ Tổng tài sản. */
export function niceZeroTicks(maxVal: number): NiceAxisTicks {
  if (!Number.isFinite(maxVal) || maxVal <= 0) {
    return { max: 1_000_000, step: 500_000, ticks: [0, 500_000, 1_000_000] };
  }
  const raw = maxVal / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag;
  const top = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let i = 0; i * step <= top; i++) ticks.push(i * step);
  return { max: top, step, ticks };
}

/** `"0"`, `"500k"`, `"5tr"`, `"170tr"`, `"1,2tỷ"`. */
export function formatAxisMoneyShort(n: number): string {
  const v = Math.abs(Math.round(n));
  if (v === 0) return "0";
  const compact = (div: number, unit: string) =>
    `${(Math.round(v / (div / 10)) / 10).toString().replace(".", ",")}${unit}`;
  if (v >= 1_000_000_000) return compact(1_000_000_000, "tỷ");
  if (v >= 1_000_000) return compact(1_000_000, "tr");
  return `${Math.round(v / 1000)}k`;
}

export interface TotalAssetsChartGeometry {
  hasData: boolean;
  topValueLabel: string;
  midValueLabel: string;
  gridYs: number[];
  totalLinePath: string;
  totalAreaPath: string;
  goldAreaPath: string;
  silverAreaPath: string;
  endX: number;
  endY: number;
  xStartLabel: string;
  xMidLabel: string;
  xEndLabel: string;
  plotBottom: number;
}

export function buildTotalAssetsChartGeometry(
  points: readonly InvestmentSeriesPoint[],
  width: number,
  height: number,
  opts?: { hidden?: boolean },
): TotalAssetsChartGeometry {
  const padTop = 18;
  const padBottom = 20;
  const plotBottom = Math.max(padTop + 20, height - padBottom);

  // Bỏ các điểm đầu chưa có mốc số dư (`cash === null` / `total === null`) để không vẽ đoạn phẳng ở 0.
  const firstValidIdx = points.findIndex(
    (pt) => pt.cash !== null && pt.total !== null,
  );
  const validPoints =
    firstValidIdx === -1
      ? []
      : points
          .slice(firstValidIdx)
          .filter(
            (
              pt,
            ): pt is InvestmentSeriesPoint & { cash: number; total: number } =>
              pt.cash !== null && pt.total !== null,
          );

  if (validPoints.length === 0 || width <= 0) {
    return {
      hasData: false,
      topValueLabel: "0",
      midValueLabel: "0",
      gridYs: [padTop, (padTop + plotBottom) / 2, plotBottom],
      totalLinePath: "",
      totalAreaPath: "",
      goldAreaPath: "",
      silverAreaPath: "",
      endX: 0,
      endY: plotBottom,
      xStartLabel: "",
      xMidLabel: "",
      xEndLabel: "",
      plotBottom,
    };
  }

  let maxVal = 0;
  const normalized = validPoints.map((pt) => {
    const total = Math.max(0, pt.total);
    const gold = Math.min(total, Math.max(0, pt.invest));
    const silver = Math.min(gold, Math.max(0, pt.silverValue ?? 0));
    if (total > maxVal) maxVal = total;
    return { date: pt.date, total, gold, silver };
  });

  const ticks = niceZeroTicks(maxVal);
  const topMax = ticks.max;
  const xAt = (i: number) =>
    normalized.length <= 1 ? width : (i * width) / (normalized.length - 1);
  const yAt = (v: number) =>
    plotBottom - (Math.max(0, v) / topMax) * (plotBottom - padTop);

  const totalLinePath = normalized
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.total).toFixed(1)}`,
    )
    .join(" ");
  const goldLinePath = normalized
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.gold).toFixed(1)}`,
    )
    .join(" ");

  const silverLinePath = normalized
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.silver).toFixed(1)}`,
    )
    .join(" ");

  const firstX = xAt(0).toFixed(1);
  const lastX = xAt(normalized.length - 1);
  const lastY = yAt(normalized[normalized.length - 1]?.total ?? 0);
  const base = plotBottom.toFixed(1);

  const totalAreaPath =
    normalized.length > 1
      ? `${totalLinePath} L${lastX.toFixed(1)} ${base} L${firstX} ${base} Z`
      : "";
  const goldAreaPath =
    normalized.length > 1
      ? `${goldLinePath} L${lastX.toFixed(1)} ${base} L${firstX} ${base} Z`
      : "";
  const hasSilver = normalized.some((p) => p.silver > 0);
  const silverAreaPath =
    normalized.length > 1 && hasSilver
      ? `${silverLinePath} L${lastX.toFixed(1)} ${base} L${firstX} ${base} Z`
      : "";
  const firstDate = normalized[0]?.date ?? "";
  const midDate = normalized[Math.floor(normalized.length / 2)]?.date ?? "";
  const lastDate = normalized[normalized.length - 1]?.date ?? "";

  return {
    hasData: true,
    topValueLabel: opts?.hidden ? "" : formatAxisMoneyShort(topMax),
    midValueLabel: opts?.hidden
      ? ""
      : formatAxisMoneyShort(Math.round(topMax / 2)),
    gridYs: [padTop, (padTop + plotBottom) / 2, plotBottom],
    totalLinePath,
    totalAreaPath,
    goldAreaPath,
    silverAreaPath,
    endX: lastX,
    endY: lastY,
    xStartLabel: normalized.length >= 2 && firstDate ? dm(firstDate) : "",
    xMidLabel: normalized.length >= 3 && midDate ? dm(midDate) : "",
    xEndLabel: lastDate ? dm(lastDate) : "",
    plotBottom,
  };
}

export interface BuyPriceChartGeometry {
  hasData: boolean;
  linePath: string;
  avgY: number | null;
  buyDots: { id: string; x: number; y: number }[];
  topLabel: string;
  startLabel: string;
  endLabel: string;
  plotTop: number;
  plotBottom: number;
}

export function buildBuyPriceChartGeometry(
  prices: readonly AssetPrice[],
  entries: readonly InvestmentEntry[],
  avgCostPerChi: number | null,
  width: number,
  height: number,
): BuyPriceChartGeometry {
  const plotTop = 16;
  const plotBottom = Math.max(plotTop + 20, height - 20);
  if (prices.length === 0 || width <= 0) {
    return {
      hasData: false,
      linePath: "",
      avgY: null,
      buyDots: [],
      topLabel: "",
      startLabel: "",
      endLabel: "",
      plotTop,
      plotBottom,
    };
  }

  const sorted = [...prices].sort((a, b) => a.date.localeCompare(b.date));
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of sorted) {
    if (p.buy < lo) lo = p.buy;
    if (p.buy > hi) hi = p.buy;
  }
  if (avgCostPerChi !== null && avgCostPerChi > 0) {
    if (avgCostPerChi < lo) lo = avgCostPerChi;
    if (avgCostPerChi > hi) hi = avgCostPerChi;
  }
  const pad = Math.max(200_000, Math.round((hi - lo) * 0.15));
  lo = Math.max(0, lo - pad);
  hi = hi + pad;
  const span = Math.max(1, hi - lo);

  const firstMs = Date.parse(`${sorted[0]?.date ?? "2026-01-01"}T00:00:00Z`);
  const lastMs = Date.parse(
    `${sorted[sorted.length - 1]?.date ?? "2026-01-01"}T00:00:00Z`,
  );
  const timeSpan = Math.max(1, lastMs - firstMs);

  const xForDate = (ymd: string, fallbackIndex: number): number => {
    if (sorted.length === 1) return width / 2;
    if (timeSpan <= 1) {
      return (fallbackIndex * width) / Math.max(1, sorted.length - 1);
    }
    const ms = Date.parse(`${ymd}T00:00:00Z`);
    const ratio = Math.min(1, Math.max(0, (ms - firstMs) / timeSpan));
    return ratio * width;
  };
  const yAt = (v: number): number =>
    plotBottom - ((v - lo) / span) * (plotBottom - plotTop);

  const linePath = sorted
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xForDate(p.date, i).toFixed(1)} ${yAt(p.buy).toFixed(1)}`,
    )
    .join(" ");

  const avgY =
    avgCostPerChi !== null && avgCostPerChi > 0 ? yAt(avgCostPerChi) : null;

  const buyEntries = entries.filter((e) => e.kind === "buy");
  const buyDots = buyEntries.map((e) => {
    const day = toVnIso(e.occurredAt).slice(0, 10);
    // Tìm giá mua vào tại hoặc trước ngày mua; fallback sang giá đầu tiên nếu mua trước khi có lịch sử giá.
    let match = sorted[0] as AssetPrice;
    for (const p of sorted) {
      if (p.date <= day) match = p;
      else break;
    }
    return {
      id: e.id,
      x: xForDate(day, 0),
      y: yAt(match.buy),
    };
  });

  const startDate = sorted[0]?.date ?? "";
  const endDate = sorted[sorted.length - 1]?.date ?? "";
  return {
    hasData: true,
    linePath,
    avgY,
    buyDots,
    topLabel: formatAxisMoneyShort(hi),
    startLabel: startDate ? dm(startDate) : "",
    endLabel: endDate ? dm(endDate) : "",
    plotTop,
    plotBottom,
  };
}
