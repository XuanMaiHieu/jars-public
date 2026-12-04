import type { InvestmentAsset, InvestmentOverview } from "@jars/core";
import { heroJarAmountSize } from "../jars/jar-shared";
import {
  HIDDEN_BALANCE_TEXT,
  HIDDEN_HEADLINE_TEXT,
  HIDDEN_PNL_TEXT,
} from "../month/hide-balance-logic";
import {
  buildOverviewHeroModel,
  formatPnlPercent,
  signedVnd,
} from "./investments-logic";

export type HeroTone = "inc" | "exp" | "tx3";

export interface HeroPartDisplay {
  key: "cash" | "gold" | "silver";
  label: string;
  dotColor: "cash" | "gold" | "silver";
  valueText: string;
  plText: string | null;
  plColor: HeroTone;
}

export interface HeroCardDisplayModel {
  hasTotal: boolean;
  showCurrency: boolean;
  totalText: string;
  totalAriaLabel: string;
  mobileTotalFontSize: number;
  eyeLabel: "Ẩn số dư" | "Hiện số dư";
  eyeIcon: "visibility" | "visibility_off";
  investPnlText: string | null;
  investPnlColor: HeroTone;
  parts: HeroPartDisplay[];
  cashPct: number;
  goldPct: number;
  silverPct: number;
}

function summarizeGroupPnl(
  overview: InvestmentOverview,
  asset: InvestmentAsset,
): { count: number; pnl: number | null; pricedCost: number } {
  let count = 0;
  let pnl: number | null = null;
  let pricedCost = 0;
  for (const p of overview.positions) {
    if (p.asset !== asset) continue;
    count += 1;
    if (p.unrealizedPnl !== null) {
      pnl = (pnl ?? 0) + p.unrealizedPnl;
      pricedCost += p.cost;
    }
  }
  return { count, pnl, pricedCost };
}

function toneOf(n: number | null): HeroTone {
  if (n === null || n === 0) return "tx3";
  return n > 0 ? "inc" : "exp";
}

function buildGroupPart(params: {
  key: "gold" | "silver";
  label: string;
  valueText: string;
  count: number;
  pnl: number | null;
  pricedCost: number;
  hidden: boolean;
}): HeroPartDisplay {
  const { key, label, valueText, count, pnl, pricedCost, hidden } = params;
  if (hidden) {
    return {
      key,
      label,
      dotColor: key,
      valueText: HIDDEN_BALANCE_TEXT,
      plText: count > 0 ? HIDDEN_PNL_TEXT : null,
      plColor: "tx3",
    };
  }
  let plText: string | null = null;
  let plColor: HeroTone = "tx3";
  if (count > 0) {
    if (pnl === null) {
      plText = "Chưa có giá";
    } else {
      const pctStr =
        pricedCost > 0
          ? ` (${formatPnlPercent((pnl / pricedCost) * 100)})`
          : "";
      plText = `${signedVnd(pnl)}${pctStr}`;
      plColor = toneOf(pnl);
    }
  }
  return {
    key,
    label,
    dotColor: key,
    valueText,
    plText,
    plColor,
  };
}

/** Chuẩn hoá toàn bộ dữ liệu hiển thị cho thẻ Tổng tài sản (desktop & mobile, hiện & ẩn). */
export function buildHeroCardDisplay(
  overview: InvestmentOverview,
  opts: { hidden: boolean },
): HeroCardDisplayModel {
  const { hidden } = opts;
  const base = buildOverviewHeroModel(overview);
  const gold = summarizeGroupPnl(overview, "gold");
  const silver = summarizeGroupPnl(overview, "silver");
  const hasSilver = silver.count > 0 || (overview.silverValue ?? 0) > 0;

  const showCurrency = hidden ? true : base.hasTotal;
  const totalText = hidden ? HIDDEN_HEADLINE_TEXT : base.totalText;
  const totalAriaLabel = hidden
    ? "Tổng tài sản đang ẩn"
    : base.hasTotal
      ? `Tổng tài sản ${base.totalText} đồng`
      : "Tổng tài sản chưa có số dư";

  const hasInvestPnl =
    overview.positions.length > 0 && overview.unrealizedPnl !== null;
  const investPnlText = !hasInvestPnl
    ? null
    : hidden
      ? `Lãi/lỗ đầu tư ${HIDDEN_PNL_TEXT}`
      : `Lãi/lỗ đầu tư ${signedVnd(overview.unrealizedPnl as number)}`;
  const investPnlColor: HeroTone = hidden
    ? "tx3"
    : toneOf(overview.unrealizedPnl);

  const cashPart: HeroPartDisplay = {
    key: "cash",
    label: "Tiền mặt",
    dotColor: "cash",
    valueText: hidden ? HIDDEN_BALANCE_TEXT : base.cashText,
    plText: null,
    plColor: "tx3",
  };
  const goldPart = buildGroupPart({
    key: "gold",
    label: "Vàng",
    valueText: base.goldText,
    count: gold.count,
    pnl: gold.pnl,
    pricedCost: gold.pricedCost,
    hidden,
  });
  const parts: HeroPartDisplay[] = [cashPart, goldPart];
  if (hasSilver) {
    parts.push(
      buildGroupPart({
        key: "silver",
        label: "Bạc",
        valueText: base.silverText,
        count: silver.count,
        pnl: silver.pnl,
        pricedCost: silver.pricedCost,
        hidden,
      }),
    );
  }

  return {
    hasTotal: base.hasTotal,
    showCurrency,
    totalText,
    totalAriaLabel,
    mobileTotalFontSize: showCurrency ? heroJarAmountSize(totalText, 34) : 24,
    eyeLabel: hidden ? "Hiện số dư" : "Ẩn số dư",
    eyeIcon: hidden ? "visibility_off" : "visibility",
    investPnlText,
    investPnlColor,
    parts,
    cashPct: base.cashPct,
    goldPct: base.goldPct,
    silverPct: base.silverPct,
  };
}
