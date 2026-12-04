import {
  type AssetPrice,
  addDays,
  formatVnDate,
  formatVnd,
  INVESTMENT_PRODUCT_LABEL,
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentProduct,
  type InvestmentProvider,
  type InvestmentView,
  toVnIso,
} from "@jars/core";
import type { PriceResult } from "../../data/price-api";
import { formatChiQty } from "./investment-form-logic";
import {
  formatQuoteTimestamp,
  pickQuoteForPosition,
  type ResolvedQuote,
} from "./investment-price-logic";

const BOARD_PROVIDERS: readonly InvestmentProvider[] = [
  "phuquy",
  "pnj",
  "btmc",
];
/** Bảng giá vàng chỉ có 2 sản phẩm vàng (bạc vẽ bảng riêng ở bước UI bạc). */
export type BoardProduct = "ring" | "sjc";
const BOARD_PRODUCTS: readonly BoardProduct[] = ["ring", "sjc"];

export type PriceDeltaColor = "inc" | "exp" | "tx3";

export interface PriceDeltaDisplay {
  text: string;
  color: PriceDeltaColor;
}

export interface PriceBoardCell {
  product: InvestmentProduct;
  side: "buy" | "sell";
  value: number | null;
  valueText: string;
  delta: PriceDeltaDisplay | null;
  best: boolean;
  targetMode: "mua" | "ban";
}

export interface PriceBoardMobileRow {
  provider: InvestmentProvider;
  providerLabel: string;
  sub: string;
  subWarning: boolean;
  buyText: string;
  buyDelta: PriceDeltaDisplay | null;
  bestBuy: boolean;
  sellText: string;
  sellDelta: PriceDeltaDisplay | null;
  bestSell: boolean;
  hasQuote: boolean;
  ariaLabel: string;
}

export interface PriceBoardDesktopRow {
  provider: InvestmentProvider;
  providerLabel: string;
  heldText: string;
  cells: [PriceBoardCell, PriceBoardCell, PriceBoardCell, PriceBoardCell];
  stampText: string;
  stampWarning: boolean;
}

export interface PriceBoardModel {
  empty: boolean;
  emptyMessage: string;
  mobileStamp: string;
  mobileStampWarning: boolean;
  mobileRows: Record<BoardProduct, PriceBoardMobileRow[]>;
  desktopRows: PriceBoardDesktopRow[];
}

function keyOf(
  provider: InvestmentProvider,
  product: InvestmentProduct,
): string {
  return `${provider}:${product}`;
}

/**
 * Lấy bản ghi giá chốt ngày gần nhất TRƯỚC `todayVn` cho từng `(provider, product)`.
 */
export function pickYesterdayPrices(
  assetPrices: readonly AssetPrice[],
  todayVn?: string,
): Map<string, AssetPrice> {
  const out = new Map<string, AssetPrice>();
  for (const row of assetPrices) {
    if (todayVn && row.date >= todayVn) continue;
    const k = keyOf(row.provider, row.product);
    const prev = out.get(k);
    if (!prev || row.date > prev.date) {
      out.set(k, row);
    }
  }
  return out;
}

/**
 * Định dạng biến động `▲ 50k`, `▼ 20k`, `— 0` so với giá chốt hôm qua.
 * Trả `null` nếu không có giá hôm qua (ẩn hoàn toàn, không hiện `0`).
 */
export function formatPriceBoardDelta(
  delta: number | null,
): PriceDeltaDisplay | null {
  if (delta === null) return null;
  if (delta === 0) return { text: "— 0", color: "tx3" };
  const abs = Math.abs(delta);
  const arrow = delta > 0 ? "▲" : "▼";
  const color: PriceDeltaColor = delta > 0 ? "inc" : "exp";
  if (abs < 1_000) {
    return { text: `${arrow} <1k`, color };
  }
  if (abs >= 1_000_000) {
    const tr = Math.round(abs / 10_000) / 100;
    return {
      text: `${arrow} ${String(tr).replace(".", ",")}tr`,
      color,
    };
  }
  return {
    text: `${arrow} ${Math.round(abs / 1000)}k`,
    color,
  };
}

function quoteTimeHm(
  q: Pick<ResolvedQuote, "sourceTime" | "fetchedAt">,
): string {
  const stamp = formatQuoteTimestamp(q);
  return stamp ? stamp.slice(0, 5) : "";
}

function quoteDateVn(
  q: Pick<ResolvedQuote, "sourceTime" | "fetchedAt">,
): string {
  const iso = q.sourceTime ?? q.fetchedAt;
  try {
    return toVnIso(iso).slice(0, 10);
  } catch {
    return "";
  }
}

function formatStaleTimeLabel(
  q: Pick<ResolvedQuote, "sourceTime" | "fetchedAt">,
  yesterdayVn?: string,
): string {
  const hm = quoteTimeHm(q);
  const d = quoteDateVn(q);
  if (hm && yesterdayVn && d === yesterdayVn) {
    return `${hm} hôm qua`;
  }
  const full = formatQuoteTimestamp(q);
  return full || hm;
}

interface CellResolved {
  quote: ResolvedQuote | null;
  hasError: boolean;
  stale: boolean;
  buyDelta: number | null;
  sellDelta: number | null;
}

function resolveCell(
  quotes: readonly PriceResult[],
  positions: readonly InvestmentView[],
  yesterdayMap: ReadonlyMap<string, AssetPrice>,
  provider: InvestmentProvider,
  product: InvestmentProduct,
): CellResolved {
  const live = quotes.find(
    (q) => q.provider === provider && q.product === product,
  );
  const resolved = pickQuoteForPosition(quotes, positions, provider, product);
  const hasError = live?.error !== undefined && live.quote === undefined;
  const stale = resolved?.stale === true || live?.stale === true;
  const prev = yesterdayMap.get(keyOf(provider, product));
  const buyDelta =
    resolved && !stale && prev !== undefined ? resolved.buy - prev.buy : null;
  const sellDelta =
    resolved && !stale && prev !== undefined ? resolved.sell - prev.sell : null;

  return {
    quote: resolved,
    hasError,
    stale,
    buyDelta,
    sellDelta,
  };
}

function findBestProviders(
  cells: ReadonlyMap<InvestmentProvider, CellResolved>,
): { bestBuy: InvestmentProvider | null; bestSell: InvestmentProvider | null } {
  const valid: { provider: InvestmentProvider; buy: number; sell: number }[] =
    [];
  for (const provider of BOARD_PROVIDERS) {
    const c = cells.get(provider);
    if (c?.quote && !c.stale) {
      valid.push({ provider, buy: c.quote.buy, sell: c.quote.sell });
    }
  }
  if (valid.length < 2) {
    return { bestBuy: null, bestSell: null };
  }
  const maxBuy = Math.max(...valid.map((v) => v.buy));
  const minSell = Math.min(...valid.map((v) => v.sell));
  const topBuy = valid.filter((v) => v.buy === maxBuy);
  const topSell = valid.filter((v) => v.sell === minSell);
  return {
    bestBuy: topBuy.length === 1 && topBuy[0] ? topBuy[0].provider : null,
    bestSell: topSell.length === 1 && topSell[0] ? topSell[0].provider : null,
  };
}

/**
 * Xây dựng dữ liệu bảng "Giá vàng hôm nay" cho cả mobile và desktop.
 * - `yesterday`: danh sách giá chốt (từ `listAssetPrices({ to: yesterdayVn })`) hoặc Map đã lọc.
 * - Tô ô tốt nhất duy nhất (hoà hoặc < 2 tiệm có giá thì không tô).
 * - Không có quote nào → `empty: true` ("Chưa lấy được giá").
 */
export function buildPriceBoard(
  quotes: readonly PriceResult[],
  yesterday: readonly AssetPrice[] | ReadonlyMap<string, AssetPrice>,
  positions: readonly InvestmentView[],
  opts?: { todayVn?: string },
): PriceBoardModel {
  const todayVn = opts?.todayVn;
  const yesterdayVn = todayVn ? addDays(todayVn, -1) : undefined;
  const yesterdayMap = Array.isArray(yesterday)
    ? pickYesterdayPrices(yesterday, todayVn)
    : (yesterday as ReadonlyMap<string, AssetPrice>);

  const matrix = new Map<
    InvestmentProduct,
    Map<InvestmentProvider, CellResolved>
  >();
  let anyQuote = false;

  for (const product of BOARD_PRODUCTS) {
    const byProv = new Map<InvestmentProvider, CellResolved>();
    for (const provider of BOARD_PROVIDERS) {
      const cell = resolveCell(
        quotes,
        positions,
        yesterdayMap,
        provider,
        product,
      );
      if (cell.quote !== null) anyQuote = true;
      byProv.set(provider, cell);
    }
    matrix.set(product, byProv);
  }

  if (!anyQuote) {
    return {
      empty: true,
      emptyMessage: "Chưa lấy được giá",
      mobileStamp: "Chưa lấy được giá",
      mobileStampWarning: false,
      mobileRows: { ring: [], sjc: [] },
      desktopRows: [],
    };
  }

  const bestByProduct: Record<
    BoardProduct,
    { bestBuy: InvestmentProvider | null; bestSell: InvestmentProvider | null }
  > = {
    ring: findBestProviders(matrix.get("ring") ?? new Map()),
    sjc: findBestProviders(matrix.get("sjc") ?? new Map()),
  };

  // Trạng thái cập nhật tổng hợp cho header mobile
  const staleMessages: string[] = [];
  let latestHm = "";
  let latestIso = "";

  for (const provider of BOARD_PROVIDERS) {
    const ringCell = matrix.get("ring")?.get(provider);
    const sjcCell = matrix.get("sjc")?.get(provider);
    const sampleQuote = ringCell?.quote ?? sjcCell?.quote ?? null;
    const isStaleOrError =
      Boolean(ringCell?.stale || sjcCell?.stale) ||
      Boolean(ringCell?.hasError || sjcCell?.hasError) ||
      sampleQuote === null;

    if (sampleQuote) {
      const iso = sampleQuote.sourceTime ?? sampleQuote.fetchedAt;
      if (!latestIso || iso > latestIso) {
        latestIso = iso;
        latestHm = quoteTimeHm(sampleQuote);
      }
    }

    if (isStaleOrError) {
      const label = INVESTMENT_PROVIDER_LABEL[provider];
      if (sampleQuote) {
        staleMessages.push(
          `${label} chưa có giá mới · đang dùng giá ${formatStaleTimeLabel(sampleQuote, yesterdayVn)}`,
        );
      } else {
        staleMessages.push(`${label} chưa có giá mới · tạm thời chưa có giá`);
      }
    }
  }

  const mobileStampWarning = staleMessages.length > 0;
  const mobileStamp = mobileStampWarning
    ? (staleMessages[0] ?? "")
    : latestHm
      ? `Cập nhật ${latestHm} · đơn vị đồng/chỉ`
      : "Đơn vị đồng/chỉ";

  const heldOf = (
    provider: InvestmentProvider,
    product: BoardProduct,
  ): number =>
    positions.find((p) => p.provider === provider && p.product === product)
      ?.heldMilli ?? 0;

  const mobileRows: Record<BoardProduct, PriceBoardMobileRow[]> = {
    ring: [],
    sjc: [],
  };

  for (const product of BOARD_PRODUCTS) {
    const byProv = matrix.get(product);
    const best = bestByProduct[product];
    for (const provider of BOARD_PROVIDERS) {
      const cell = byProv?.get(provider);
      const q = cell?.quote ?? null;
      const heldMilli = heldOf(provider, product);
      const providerLabel = INVESTMENT_PROVIDER_LABEL[provider];
      const stale = Boolean(cell?.stale);
      const hm = q ? quoteTimeHm(q) : "";

      let sub = "";
      let subWarning = false;
      if (!q) {
        sub = "chưa có giá";
        subWarning = true;
      } else if (stale) {
        const staleTime = formatStaleTimeLabel(q, yesterdayVn);
        sub =
          heldMilli > 0
            ? `giữ ${formatChiQty(heldMilli)} chỉ · giá ${staleTime}`
            : `giá ${staleTime}`;
        subWarning = true;
      } else {
        sub = heldMilli > 0 ? `giữ ${formatChiQty(heldMilli)} chỉ · ${hm}` : hm;
      }

      const buyText = q ? formatVnd(q.buy, { symbol: false }) : "—";
      const sellText = q ? formatVnd(q.sell, { symbol: false }) : "—";
      const bestBuy = best.bestBuy === provider;
      const bestSell = best.bestSell === provider;

      mobileRows[product].push({
        provider,
        providerLabel,
        sub,
        subWarning,
        buyText,
        buyDelta: formatPriceBoardDelta(cell?.buyDelta ?? null),
        bestBuy,
        sellText,
        sellDelta: formatPriceBoardDelta(cell?.sellDelta ?? null),
        bestSell,
        hasQuote: q !== null,
        ariaLabel: q
          ? `${providerLabel} (${INVESTMENT_PRODUCT_LABEL[product]}): mua vào ${buyText}, bán ra ${sellText}. Bấm để ghi mua ở tiệm này`
          : `${providerLabel} (${INVESTMENT_PRODUCT_LABEL[product]}): chưa có giá. Bấm để ghi mua ở tiệm này`,
      });
    }
  }

  const desktopRows: PriceBoardDesktopRow[] = BOARD_PROVIDERS.map(
    (provider) => {
      const ringCell = matrix.get("ring")?.get(provider);
      const sjcCell = matrix.get("sjc")?.get(provider);
      const ringHeld = heldOf(provider, "ring");
      const sjcHeld = heldOf(provider, "sjc");

      const heldParts: string[] = [];
      if (ringHeld > 0) heldParts.push(`${formatChiQty(ringHeld)} chỉ nhẫn`);
      if (sjcHeld > 0) heldParts.push(`${formatChiQty(sjcHeld)} chỉ SJC`);
      const heldText =
        heldParts.length > 0 ? `giữ ${heldParts.join(" · ")}` : "";

      const makeCell = (
        product: BoardProduct,
        side: "buy" | "sell",
        resolved: CellResolved | undefined,
        heldMilli: number,
      ): PriceBoardCell => {
        const q = resolved?.quote ?? null;
        const val = q ? (side === "buy" ? q.buy : q.sell) : null;
        const rawDelta =
          resolved === undefined
            ? null
            : side === "buy"
              ? resolved.buyDelta
              : resolved.sellDelta;
        const best =
          side === "buy"
            ? bestByProduct[product].bestBuy === provider
            : bestByProduct[product].bestSell === provider;
        return {
          product,
          side,
          value: val,
          valueText: val !== null ? formatVnd(val, { symbol: false }) : "—",
          delta: formatPriceBoardDelta(rawDelta),
          best,
          targetMode: side === "buy" && heldMilli > 0 ? "ban" : "mua",
        };
      };

      const sampleQuote = ringCell?.quote ?? sjcCell?.quote ?? null;
      const anyStale =
        Boolean(ringCell?.stale || sjcCell?.stale) ||
        Boolean(ringCell?.hasError || sjcCell?.hasError) ||
        sampleQuote === null;

      let stampText = "—";
      if (sampleQuote) {
        if (anyStale) {
          const iso = sampleQuote.sourceTime ?? sampleQuote.fetchedAt;
          try {
            const d = formatVnDate(iso, "short").slice(0, 5);
            stampText = `${quoteTimeHm(sampleQuote)} ${d}`;
          } catch {
            stampText = quoteTimeHm(sampleQuote) || "—";
          }
        } else {
          stampText = quoteTimeHm(sampleQuote) || "—";
        }
      }

      return {
        provider,
        providerLabel: INVESTMENT_PROVIDER_LABEL[provider],
        heldText,
        cells: [
          makeCell("ring", "buy", ringCell, ringHeld),
          makeCell("ring", "sell", ringCell, ringHeld),
          makeCell("sjc", "buy", sjcCell, sjcHeld),
          makeCell("sjc", "sell", sjcCell, sjcHeld),
        ],
        stampText,
        stampWarning: anyStale,
      };
    },
  );

  return {
    empty: false,
    emptyMessage: "",
    mobileStamp,
    mobileStampWarning,
    mobileRows,
    desktopRows,
  };
}
