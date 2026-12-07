import {
  formatQtyMilli,
  formatVnDate,
  type InvestmentEntryListItem,
  type InvestmentOverview,
  type JarDetail,
  type JarView,
} from "@jars/core";
import { shortVnd, vnd } from "./jar-shared";

export interface GrowthInvestSummary {
  investValue: number;
  cost: number;
  unrealizedPnl: number | null;
  totalWithInvest: number;
  cashPct: number;
  investPct: number;
  assetBreakdownText: string;
  assetShortTags: string;
  costPnlText: string;
  pnlTone: "inc" | "exp" | "tx3";
}

/** Kiểm tra hũ có phải là hũ tích luỹ đầu tiên (nhận `investNet` & `loanNet`). */
export function isPrimarySavingJar(
  jar: Pick<JarView, "id" | "kind" | "status">,
  allJars: Iterable<JarView>,
): boolean {
  if (jar.kind !== "saving" || jar.status === "closed") return false;
  const savingJars = [...allJars]
    .filter((j) => j.kind === "saving" && j.status !== "closed")
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  return savingJars[0]?.id === jar.id;
}

function buildAssetLabels(overview: InvestmentOverview): {
  assetBreakdownText: string;
  assetShortTags: string;
} {
  const heldGold = overview.positions.some(
    (p) => !p.product.startsWith("silver_") && p.heldMilli > 0,
  );
  const heldSilver = overview.positions.some(
    (p) => p.product.startsWith("silver_") && p.heldMilli > 0,
  );
  const goldVal = overview.goldValue ?? 0;
  const silverVal = overview.silverValue ?? 0;

  const shortParts: string[] = [];
  if (heldGold || goldVal > 0) shortParts.push("Vàng");
  if (heldSilver || silverVal > 0) shortParts.push("Bạc");
  const assetShortTags =
    shortParts.length > 0 ? shortParts.join(" · ") : "Đầu tư";

  const detailParts: string[] = [];
  if (goldVal > 0) detailParts.push(`Vàng ${shortVnd(goldVal)}`);
  else if (heldGold) detailParts.push("Vàng");
  if (silverVal > 0) detailParts.push(`Bạc ${shortVnd(silverVal)}`);
  else if (heldSilver) detailParts.push("Bạc");
  const assetBreakdownText =
    detailParts.length > 0 ? detailParts.join(" · ") : "Vàng · Bạc";

  return { assetBreakdownText, assetShortTags };
}

function formatCostPnlText(
  cost: number,
  pnl: number | null,
): { costPnlText: string; pnlTone: "inc" | "exp" | "tx3" } {
  const costText = `vốn ${shortVnd(cost)}`;
  if (pnl === null || pnl === 0) {
    return { costPnlText: costText, pnlTone: "tx3" };
  }
  const sign = pnl > 0 ? "+" : "−";
  return {
    costPnlText: `${costText} · ${sign}${shortVnd(Math.abs(pnl))}`,
    pnlTone: pnl > 0 ? "inc" : "exp",
  };
}

/** Tính số liệu tóm tắt phần Đầu tư gắn với hũ Tăng trưởng (`V2TangTruongDauTu`). */
export function buildGrowthInvestSummary(
  cashBalance: number,
  overview: InvestmentOverview | undefined,
): GrowthInvestSummary | null {
  if (!overview) return null;
  if (overview.investValue <= 0 && overview.cost <= 0) return null;

  const totalWithInvest = cashBalance + overview.investValue;
  let cashPct = 0;
  let investPct = 100;
  if (cashBalance > 0 && overview.investValue > 0) {
    investPct = Math.max(
      1,
      Math.min(
        99,
        Math.round(
          (overview.investValue / (cashBalance + overview.investValue)) * 100,
        ),
      ),
    );
    cashPct = 100 - investPct;
  } else if (overview.investValue <= 0) {
    cashPct = 100;
    investPct = 0;
  }

  const { assetBreakdownText, assetShortTags } = buildAssetLabels(overview);
  const { costPnlText, pnlTone } = formatCostPnlText(
    overview.cost,
    overview.unrealizedPnl,
  );

  return {
    investValue: overview.investValue,
    cost: overview.cost,
    unrealizedPnl: overview.unrealizedPnl,
    totalWithInvest,
    cashPct,
    investPct,
    assetBreakdownText,
    assetShortTags,
    costPnlText,
    pnlTone,
  };
}

/** Phụ đề cho dòng đổi tài sản trong sổ Tăng trưởng: `"Tiền mặt → 2 chỉ · 14:20"`. */
export function formatInvestmentEntrySubtitle(
  entry: InvestmentEntryListItem,
): string {
  const asset = entry.investment.product.startsWith("silver_")
    ? "silver"
    : "gold";
  const qty = formatQtyMilli(entry.qtyMilli, asset);
  const time = formatVnDate(entry.occurredAt, "time");
  return entry.kind === "buy"
    ? `Tiền mặt → ${qty} · ${time}`
    : `${qty} → tiền mặt · ${time}`;
}

/** Tổng cộng vào/ra hiển thị trên đầu thẻ Biến động tháng này (gồm cả đổi tài sản). */
export function sumLedgerHeaderTotals(
  detail: Pick<JarDetail, "monthIn" | "monthOut">,
  investEntries: readonly InvestmentEntryListItem[],
  startDate: string,
): { monthIn: number; monthOut: number } {
  const startIso = `${startDate}T00:00:00+07:00`;
  let monthIn = detail.monthIn;
  let monthOut = detail.monthOut;
  for (const e of investEntries) {
    if (e.occurredAt < startIso) continue;
    if (e.kind === "sell") monthIn += e.amount;
    else monthOut += e.amount;
  }
  return { monthIn, monthOut };
}

/** Hiển thị giá trị đầu tư đầy đủ cho thẻ tổng kết. */
export function formatInvestVnd(amount: number): string {
  return `${vnd(amount)} ₫`;
}
