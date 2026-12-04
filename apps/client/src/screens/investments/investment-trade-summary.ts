import {
  computePosition,
  firstNegativeHolding,
  formatVnd,
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentEntry,
  type InvestmentProduct,
  type InvestmentProvider,
  type JarView,
  mulDivRound,
  priceUnitMilli,
} from "@jars/core";
import {
  computeGrowthImpact,
  type EditComparisonModel,
  formatChiQty,
  previewRealizedPnl,
  SHORT_PRODUCT_LABEL,
} from "./investment-form-logic";
import {
  assetOfProduct,
  formatSilverPieceOrLuong,
  isSilverProduct,
  priceUnitLabel,
} from "./investment-silver-logic";

export interface TradeSummaryFact {
  key: string;
  from: string;
  to: string | null;
  toColor: "tx" | "inc" | "exp";
}

export interface TradeSummaryModel {
  formulaText: string;
  totalSignedText: string;
  totalColor: "tx" | "inc";
  editComparison: EditComparisonModel | null;
  facts: TradeSummaryFact[];
  footNote: string;
}

export interface TradeSummaryPositionInput {
  product: InvestmentProduct;
  provider: InvestmentProvider;
  heldMilli: number;
  cost: number;
  avgCostPerChi: number | null;
  /** Vốn TB trên một đơn vị báo giá (bạc: lượng). Thiếu → dùng `avgCostPerChi`. */
  avgCostPerUnit?: number | null;
  entries?: readonly InvestmentEntry[];
}

/** Số liệu thẻ Tóm tắt ở cột phải form Desktop (số nguyên VND, round half up). */
export function buildTradeSummary(
  position: TradeSummaryPositionInput,
  mode: "mua" | "ban",
  qtyMilli: number | null,
  total: number | null,
  editingEntry?: Pick<
    InvestmentEntry,
    "id" | "kind" | "qtyMilli" | "amount" | "occurredAt"
  > | null,
  opts?: {
    unitPrice?: number | null;
    savingJar?: Pick<JarView, "name" | "balance"> | null;
  },
): TradeSummaryModel {
  const safeQty = qtyMilli !== null && qtyMilli > 0 ? qtyMilli : 0;
  const safeTotal = total !== null && total > 0 ? total : 0;
  const asset = assetOfProduct(position.product);
  const unitMilli = priceUnitMilli(asset);
  const unitName = priceUnitLabel(asset);
  const qtyLabel = (q: number): string =>
    isSilverProduct(position.product)
      ? formatSilverPieceOrLuong(position.product, q)
      : `${formatChiQty(q)} chỉ`;
  const unitPrice =
    opts?.unitPrice && opts.unitPrice > 0
      ? opts.unitPrice
      : safeQty > 0 && safeTotal > 0
        ? mulDivRound(safeTotal, unitMilli, safeQty)
        : 0;
  const fmtVnd = (n: number) => formatVnd(n, { symbol: false });
  const fmtSigned = (n: number) =>
    formatVnd(n, { sign: "always", symbol: false });

  const growth = computeGrowthImpact({
    savingJar: opts?.savingJar ?? null,
    mode,
    amount: safeTotal,
    qtyMilli,
    originalEntry: editingEntry ?? null,
    product: position.product,
  });

  const heldBefore = Math.max(0, position.heldMilli);
  const costBefore = Math.max(0, position.cost);
  const avgBefore =
    position.avgCostPerUnit ??
    position.avgCostPerChi ??
    (heldBefore > 0 ? mulDivRound(costBefore, unitMilli, heldBefore) : null);

  let valid = safeQty > 0 && safeTotal > 0;
  let heldAfter = heldBefore;
  let avgAfter: number | null = avgBefore;
  let realizedPnl: number | null = null;

  if (valid) {
    if (editingEntry) {
      if (position.entries && position.entries.length > 0) {
        const simulated = position.entries.map((e) =>
          e.id === editingEntry.id
            ? { ...e, qtyMilli: safeQty, amount: safeTotal }
            : e,
        );
        if (firstNegativeHolding(simulated) !== null) {
          valid = false;
        } else {
          const nextState = computePosition(simulated);
          heldAfter = Math.max(0, nextState.heldMilli);
          avgAfter =
            heldAfter > 0
              ? mulDivRound(nextState.cost, unitMilli, heldAfter)
              : null;
          if (mode === "ban") {
            const baseState = computePosition(
              position.entries.filter((e) => e.id !== editingEntry.id),
            );
            realizedPnl =
              previewRealizedPnl(baseState, safeQty, safeTotal, asset)
                ?.realizedPnl ?? null;
          }
        }
      } else if (mode === "mua") {
        heldAfter = heldBefore - editingEntry.qtyMilli + safeQty;
        if (heldAfter < 0) {
          valid = false;
        } else {
          const costAfter = Math.max(
            0,
            costBefore - editingEntry.amount + safeTotal,
          );
          avgAfter =
            heldAfter > 0 ? mulDivRound(costAfter, unitMilli, heldAfter) : null;
        }
      } else {
        const baseHeld = heldBefore + editingEntry.qtyMilli;
        const baseCost =
          heldBefore > 0
            ? mulDivRound(costBefore, baseHeld, heldBefore)
            : mulDivRound(
                editingEntry.amount,
                baseHeld,
                Math.max(1, editingEntry.qtyMilli),
              );
        const pnl = previewRealizedPnl(
          { heldMilli: baseHeld, cost: baseCost },
          safeQty,
          safeTotal,
          asset,
        );
        if (!pnl) {
          valid = false;
        } else {
          heldAfter = baseHeld - safeQty;
          avgAfter =
            heldAfter > 0
              ? mulDivRound(baseCost - pnl.costShare, unitMilli, heldAfter)
              : null;
          realizedPnl = pnl.realizedPnl;
        }
      }
    } else if (mode === "mua") {
      heldAfter = heldBefore + safeQty;
      const costAfter = costBefore + safeTotal;
      avgAfter =
        heldAfter > 0 ? mulDivRound(costAfter, unitMilli, heldAfter) : null;
    } else {
      const pnl = previewRealizedPnl(
        { heldMilli: heldBefore, cost: costBefore },
        safeQty,
        safeTotal,
        asset,
      );
      if (!pnl) {
        valid = false;
      } else {
        heldAfter = heldBefore - safeQty;
        avgAfter = heldAfter > 0 ? avgBefore : null;
        realizedPnl = pnl.realizedPnl;
      }
    }
  }

  const posLabel = `${SHORT_PRODUCT_LABEL[position.product]} · ${INVESTMENT_PROVIDER_LABEL[position.provider]}`;
  const facts: TradeSummaryFact[] = [
    {
      key: `Đang giữ (${posLabel})`,
      from: qtyLabel(heldBefore),
      to: valid ? qtyLabel(heldAfter) : null,
      toColor: "tx",
    },
    {
      key: `Vốn TB / ${unitName}`,
      from: avgBefore !== null ? fmtVnd(avgBefore) : "—",
      to:
        mode === "mua" || editingEntry
          ? valid
            ? avgAfter !== null
              ? fmtVnd(avgAfter)
              : "—"
            : null
          : null,
      toColor: "tx",
    },
  ];

  if (growth.fromBalance !== null) {
    facts.push({
      key: growth.label,
      from: fmtVnd(growth.fromBalance),
      to: valid && growth.toBalance !== null ? fmtVnd(growth.toBalance) : null,
      toColor: mode === "ban" ? "inc" : "tx",
    });
  }

  if (mode === "ban") {
    facts.push({
      key: "Lãi/lỗ chốt",
      from: valid && realizedPnl !== null ? fmtSigned(realizedPnl) : "—",
      to: null,
      toColor: realizedPnl === null ? "tx" : realizedPnl >= 0 ? "inc" : "exp",
    });
  }

  return {
    formulaText: `${safeQty > 0 ? qtyLabel(safeQty) : `0 ${unitName}`} × ${unitPrice > 0 ? fmtVnd(unitPrice) : "—"}`,
    totalSignedText:
      safeTotal > 0 ? `${mode === "ban" ? "+" : "−"}${fmtVnd(safeTotal)}` : "0",
    totalColor: mode === "ban" ? "inc" : "tx",
    editComparison: growth.editComparison,
    facts,
    footNote: growth.cashFootNote,
  };
}
