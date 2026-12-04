import {
  addDays,
  formatQtyMilli,
  formatVnd,
  INVESTMENT_PRODUCT_LABEL,
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentAsset,
  type InvestmentOverview,
  type InvestmentProduct,
  type InvestmentProvider,
  type InvestmentView,
} from "@jars/core";
import type { PriceResult } from "../../data/price-api";
import {
  exactPieceCount,
  isSilverProduct,
  priceUnitLabel,
  SILVER_SPECS,
} from "./investment-silver-logic";

export * from "./investment-form-logic";
export * from "./investment-price-board-logic";
export * from "./investment-price-logic";
export * from "./investment-silver-board-logic";
export * from "./investment-silver-form-logic";
export * from "./investment-silver-logic";

export const PRODUCTS: readonly ("ring" | "sjc")[] = ["ring", "sjc"];
export const PROVIDERS: readonly InvestmentProvider[] = [
  "phuquy",
  "pnj",
  "btmc",
];

export function yesterdayPriceQueryRange(yesterdayVn: string): {
  from: string;
  to: string;
} {
  return { from: addDays(yesterdayVn, -7), to: yesterdayVn };
}

export const PRODUCT_ICON: Record<InvestmentProduct, string> = {
  ring: "trip_origin",
  sjc: "crop_7_5",
  silver_1l: "crop_square",
  silver_5l: "crop_square",
  silver_10l: "view_agenda",
  silver_500g: "view_agenda",
  silver_1kg: "view_agenda",
};

export function vnd(n: number): string {
  return formatVnd(n, { symbol: false });
}

export function signedVnd(n: number): string {
  return formatVnd(n, { sign: "always", symbol: false });
}

/** `YYYY-MM-DD` → `dd/MM`. */
export function dm(ymd: string): string {
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
}

/** `YYYY-MM-DD` → `dd/MM/yyyy`. */
export function dmy(ymd: string): string {
  return `${dm(ymd)}/${ymd.slice(0, 4)}`;
}

/** Định dạng % lãi/lỗ kiểu Việt: `+0,6%`, `−1,5%`, `0,0%`. */
export function formatPnlPercent(pct: number): string {
  const roundedTenths = Math.round(Math.abs(pct) * 10);
  const whole = Math.floor(roundedTenths / 10);
  const tenth = roundedTenths % 10;
  const sign = roundedTenths === 0 ? "" : pct > 0 ? "+" : "−";
  return `${sign}${whole},${tenth}%`;
}

export interface PositionDisplayModel {
  id: string;
  name: string;
  asset: InvestmentAsset;
  /** Đơn vị báo giá: `chỉ` (vàng) / `lượng` (bạc). */
  unitLabel: "chỉ" | "lượng";
  productLabel: string;
  providerLabel: string;
  icon: string;
  heldText: string;
  /** Bảng desktop: dòng chính ("1 thỏi" / "4 chỉ") + dòng phụ ("26,6667 lượng") hoặc null. */
  heldPrimaryText: string;
  heldSecondaryText: string | null;
  /** Dòng phụ thẻ mobile: "Ancarat · 1 thỏi" hoặc "Phú Quý · vốn 5.460.000". */
  mobileSubText: string;
  heldMilli: number;
  valueText: string;
  plText: string;
  plColor: "inc" | "exp" | "tx3";
  costText: string;
  avgCostText: string;
  buyPriceText: string;
  noPrice: boolean;
  staleLabel: string | null;
  ariaLabel: string;
}

export function buildPositionDisplay(
  p: InvestmentView,
  quotes?: readonly PriceResult[],
): PositionDisplayModel {
  const productLabel = INVESTMENT_PRODUCT_LABEL[p.product];
  const providerLabel = INVESTMENT_PROVIDER_LABEL[p.provider];
  const heldText = formatQtyMilli(p.heldMilli, p.asset);
  const pieces = isSilverProduct(p.product)
    ? exactPieceCount(p.product, p.heldMilli)
    : null;
  const pieceUnit = isSilverProduct(p.product)
    ? SILVER_SPECS[p.product].pieceUnit
    : "";
  const common = {
    asset: p.asset,
    unitLabel: priceUnitLabel(p.asset),
    heldPrimaryText: pieces !== null ? `${pieces} ${pieceUnit}` : heldText,
    heldSecondaryText: pieces !== null ? heldText : null,
    mobileSubText:
      pieces !== null
        ? `${providerLabel} · ${pieces} ${pieceUnit}`
        : p.asset === "silver"
          ? `${providerLabel} · vốn ${vnd(p.cost)}`
          : providerLabel,
  };
  // Bạc: vốn TB/lượng (`avgCostPerUnit`); vàng: `avgCostPerChi` (= `avgCostPerUnit`).
  const avg = p.asset === "silver" ? p.avgCostPerUnit : p.avgCostPerChi;
  const avgCostText = avg !== null ? vnd(avg) : "—";
  const matchingQuote = quotes?.find(
    (q) => q.provider === p.provider && q.product === p.product,
  );
  const isStale =
    p.price !== null && (p.price.stale || matchingQuote?.stale === true);

  if (p.noPrice || p.price === null || p.unrealizedPnl === null) {
    return {
      ...common,
      id: p.id,
      name: p.name,
      productLabel,
      providerLabel,
      icon: PRODUCT_ICON[p.product],
      heldText,
      heldMilli: p.heldMilli,
      valueText: vnd(p.value),
      plText: "",
      plColor: "tx3",
      costText: vnd(p.cost),
      avgCostText,
      buyPriceText: "Chưa có giá",
      noPrice: true,
      staleLabel: null,
      ariaLabel: `${productLabel} ${providerLabel}, đang giữ ${heldText}, chưa có giá`,
    };
  }

  const pl = p.unrealizedPnl;
  const pctStr =
    p.unrealizedPct !== null ? ` (${formatPnlPercent(p.unrealizedPct)})` : "";
  const plText = `${signedVnd(pl)}${pctStr}`;
  const plColor = pl > 0 ? "inc" : pl < 0 ? "exp" : "tx3";
  const valueText = vnd(p.value);
  return {
    ...common,
    id: p.id,
    name: p.name,
    productLabel,
    providerLabel,
    icon: PRODUCT_ICON[p.product],
    heldText,
    heldMilli: p.heldMilli,
    valueText,
    plText,
    plColor,
    costText: vnd(p.cost),
    avgCostText,
    buyPriceText: vnd(p.price.buy),
    noPrice: false,
    staleLabel: isStale ? `Giá ngày ${dm(p.price.date)}` : null,
    ariaLabel: `${productLabel} ${providerLabel}, đang giữ ${heldText}, giá trị ${valueText} đồng, ${pl >= 0 ? "lãi" : "lỗ"} ${vnd(Math.abs(pl))}`,
  };
}

type Tone = "inc" | "exp" | "tx3";

export interface OverviewHeroModel {
  hasTotal: boolean;
  totalText: string;
  cashText: string;
  goldText: string;
  silverText: string;
  cashPct: number;
  goldPct: number;
  silverPct: number;
  goldCount: number;
  silverCount: number;
  /** Lãi/lỗ chưa chốt của riêng nhóm; null khi nhóm không có vị thế có giá. */
  goldPlText: string | null;
  goldPlColor: Tone;
  silverPlText: string | null;
  silverPlColor: Tone;
  todayText: string | null;
  todayIcon: "trending_up" | "trending_down";
  todayColor: Tone;
  totalPlText: string | null;
  totalPlColor: Tone;
  costText: string;
}

/** Tổng giá trị, số vị thế và lãi/lỗ chưa chốt của một nhóm tài sản. */
export function summarizeAsset(
  positions: readonly InvestmentView[],
  asset: InvestmentAsset,
): { value: number; count: number; pnl: number | null } {
  let value = 0;
  let count = 0;
  let pnl: number | null = null;
  for (const p of positions) {
    if (p.asset !== asset) continue;
    count += 1;
    value += p.value;
    if (p.unrealizedPnl !== null) pnl = (pnl ?? 0) + p.unrealizedPnl;
  }
  return { value, count, pnl };
}

const toneOf = (n: number | null): Tone =>
  n === null || n === 0 ? "tx3" : n > 0 ? "inc" : "exp";

export function buildOverviewHeroModel(
  overview: InvestmentOverview,
): OverviewHeroModel {
  const cash = overview.cash ?? 0;
  const goldSum = summarizeAsset(overview.positions, "gold");
  const silverSum = summarizeAsset(overview.positions, "silver");
  const gold = overview.goldValue ?? goldSum.value;
  const silver = overview.silverValue ?? silverSum.value;
  const total = overview.totalAssets;
  const hasTotal = total !== null && total > 0;
  const denom = hasTotal ? (total as number) : gold + silver;
  const pct = (v: number) =>
    denom > 0 ? Math.min(100, Math.max(0, (v / denom) * 100)) : 0;
  const cashPct = hasTotal ? pct(cash) : gold + silver > 0 ? 0 : 100;
  const day = overview.todayChange;
  const todayText = day === null ? null : day === 0 ? "±0" : signedVnd(day);
  const todayColor =
    day === null || day === 0 ? "tx3" : day > 0 ? "inc" : "exp";
  const todayIcon = day !== null && day < 0 ? "trending_down" : "trending_up";
  const pl = overview.unrealizedPnl;
  const totalPlText =
    pl === null
      ? null
      : `${signedVnd(pl)}${
          overview.cost > 0
            ? ` (${formatPnlPercent((pl / overview.cost) * 100)})`
            : ""
        }`;
  const totalPlColor = pl === null || pl === 0 ? "tx3" : pl > 0 ? "inc" : "exp";

  return {
    hasTotal: total !== null,
    totalText: total !== null ? vnd(total) : "Chưa có số dư",
    cashText: overview.cash !== null ? vnd(overview.cash) : "Chưa chốt số dư",
    goldText: vnd(gold),
    silverText: vnd(silver),
    cashPct,
    goldPct: pct(gold),
    silverPct: pct(silver),
    goldCount: goldSum.count,
    silverCount: silverSum.count,
    goldPlText: goldSum.pnl === null ? null : signedVnd(goldSum.pnl),
    goldPlColor: toneOf(goldSum.pnl),
    silverPlText: silverSum.pnl === null ? null : signedVnd(silverSum.pnl),
    silverPlColor: toneOf(silverSum.pnl),
    todayText,
    todayIcon,
    todayColor,
    totalPlText,
    totalPlColor,
    costText: vnd(overview.cost),
  };
}
