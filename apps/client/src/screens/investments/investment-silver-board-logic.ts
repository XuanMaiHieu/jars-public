import {
  type AssetPrice,
  formatQtyMilli,
  formatVnd,
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentProvider,
  type InvestmentView,
  valueAtPrice,
} from "@jars/core";
import type { PriceResult } from "../../data/price-api";
import {
  formatPriceBoardDelta,
  type PriceDeltaDisplay,
  pickYesterdayPrices,
} from "./investment-price-board-logic";
import {
  formatQuoteTimestamp,
  pickQuoteForPosition,
  type ResolvedQuote,
} from "./investment-price-logic";
import {
  formatSilverPieceOrLuong,
  heldOf,
  SILVER_PRODUCTS,
  SILVER_PROVIDERS,
  SILVER_SPECS,
  type SilverProduct,
} from "./investment-silver-logic";

/** Bảng "Giá bạc hôm nay": hàng quy cách × 3 hãng, đồng/LƯỢNG (`V2BacDauTu`, `V2DesktopBac`). */

export interface SilverBoardRow {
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
  /** Hãng không bán quy cách này: dòng mờ, không bấm được. */
  disabled: boolean;
  ariaLabel: string;
}

export interface SilverBoardSpecModel {
  rows: SilverBoardRow[];
  /** "1 thỏi = 26,6667 lượng · rẻ nhất ≈ X ₫/thỏi…"; null cho quy cách 1 lượng hoặc khi không hãng nào bán. */
  pieceNote: string | null;
}

export interface SilverBoardCell {
  side: "buy" | "sell";
  value: number | null;
  valueText: string;
  delta: PriceDeltaDisplay | null;
  best: boolean;
  hasQuote: boolean;
  targetMode: "mua" | "ban";
}

export interface SilverBoardDesktopRow {
  product: SilverProduct;
  name: string;
  heldText: string;
  /** Theo SILVER_PROVIDERS; mỗi hãng 2 ô [Mua vào, Bán ra]. */
  groups: {
    provider: InvestmentProvider;
    cells: [SilverBoardCell, SilverBoardCell];
  }[];
}

export interface SilverPriceBoardModel {
  empty: boolean;
  emptyMessage: string;
  mobileStamp: string;
  mobileStampWarning: boolean;
  mobileBySpec: Record<SilverProduct, SilverBoardSpecModel>;
  desktopRows: SilverBoardDesktopRow[];
  desktopFooterNote: string;
}

/** Lưới desktop: 1 cột quy cách và 6 ô giá, khớp `V2DesktopBac`. */
export const SILVER_DESKTOP_TABLE_LAYOUT = {
  specMinWidth: 130,
  priceMinWidth: 96,
  specFlex: 1.2,
  priceFlex: 1,
  gap: 10,
  horizontalPadding: 18,
  priceColumnCount: 6,
} as const;

/**
 * Chiều rộng nhỏ nhất để các cột giá không bị co dưới thiết kế.
 * `ScrollView` chỉ cần cuộn khi vùng bảng hẹp hơn kích thước này.
 */
export function silverDesktopTableMinWidth(): number {
  const layout = SILVER_DESKTOP_TABLE_LAYOUT;
  const columnCount = layout.priceColumnCount + 1;
  return (
    layout.specMinWidth +
    layout.priceMinWidth * layout.priceColumnCount +
    layout.gap * (columnCount - 1) +
    layout.horizontalPadding * 2
  );
}

/**
 * Bề rộng nội dung bảng trong ScrollView ngang: bằng khung khi đủ chỗ (không cuộn),
 * chỉ lớn hơn khung khi khung hẹp hơn bề rộng tối thiểu. Chưa đo được khung → tối thiểu.
 */
export function silverDesktopTableContentWidth(viewportWidth: number): number {
  return Math.max(silverDesktopTableMinWidth(), Math.floor(viewportWidth));
}

/** Tiêu đề hãng luôn phủ đúng hai cột giá kề nhau. */
export function silverDesktopProviderGroupMinWidth(): number {
  const layout = SILVER_DESKTOP_TABLE_LAYOUT;
  return layout.priceMinWidth * 2 + layout.gap;
}

interface Cell {
  quote: ResolvedQuote | null;
  buyDelta: number | null;
  sellDelta: number | null;
}

export interface BestSilver {
  bestBuy: InvestmentProvider | null;
  bestSell: InvestmentProvider | null;
}

/** Mua vào cao nhất / bán ra thấp nhất; hoà hoặc < 2 hãng có giá (không cũ) thì không tô. */
export function findBestSilverProviders(
  cells: ReadonlyMap<InvestmentProvider, Pick<Cell, "quote">>,
): BestSilver {
  const valid: { provider: InvestmentProvider; buy: number; sell: number }[] =
    [];
  for (const provider of SILVER_PROVIDERS) {
    const q = cells.get(provider)?.quote;
    if (q && !q.stale) valid.push({ provider, buy: q.buy, sell: q.sell });
  }
  if (valid.length < 2) return { bestBuy: null, bestSell: null };
  const maxBuy = Math.max(...valid.map((v) => v.buy));
  const minSell = Math.min(...valid.map((v) => v.sell));
  const topBuy = valid.filter((v) => v.buy === maxBuy);
  const topSell = valid.filter((v) => v.sell === minSell);
  return {
    bestBuy: topBuy.length === 1 && topBuy[0] ? topBuy[0].provider : null,
    bestSell: topSell.length === 1 && topSell[0] ? topSell[0].provider : null,
  };
}

const vnd = (n: number) => formatVnd(n, { symbol: false });
const hmOf = (q: ResolvedQuote) => formatQuoteTimestamp(q).slice(0, 5);

export function buildSilverPriceBoard(
  quotes: readonly PriceResult[],
  yesterday: readonly AssetPrice[],
  positions: readonly InvestmentView[],
  opts?: { todayVn?: string },
): SilverPriceBoardModel {
  const yMap = pickYesterdayPrices(yesterday, opts?.todayVn);
  const matrix = new Map<string, Map<InvestmentProvider, Cell>>();
  let any = false;
  for (const product of SILVER_PRODUCTS) {
    const byProv = new Map<InvestmentProvider, Cell>();
    for (const provider of SILVER_PROVIDERS) {
      const quote = pickQuoteForPosition(quotes, positions, provider, product);
      const prev = yMap.get(`${provider}:${product}`);
      const fresh = quote !== null && !quote.stale && prev !== undefined;
      if (quote) any = true;
      byProv.set(provider, {
        quote,
        buyDelta: fresh ? quote.buy - prev.buy : null,
        sellDelta: fresh ? quote.sell - prev.sell : null,
      });
    }
    matrix.set(product, byProv);
  }

  const mobileBySpec = {} as Record<SilverProduct, SilverBoardSpecModel>;
  if (!any) {
    for (const product of SILVER_PRODUCTS) {
      mobileBySpec[product] = { rows: [], pieceNote: null };
    }
    return {
      empty: true,
      emptyMessage: "Chưa lấy được giá",
      mobileStamp: "Chưa lấy được giá",
      mobileStampWarning: false,
      mobileBySpec,
      desktopRows: [],
      desktopFooterNote: "",
    };
  }

  const latestByProvider = new Map<InvestmentProvider, string>();
  const staleLabels = new Set<string>();
  let latestHm = "";
  let latestIso = "";
  for (const product of SILVER_PRODUCTS) {
    const byProv = matrix.get(product);
    for (const provider of SILVER_PROVIDERS) {
      const q = byProv?.get(provider)?.quote;
      if (!q) continue;
      if (q.stale) staleLabels.add(INVESTMENT_PROVIDER_LABEL[provider]);
      const iso = q.sourceTime ?? q.fetchedAt;
      if (iso > latestIso) {
        latestIso = iso;
        latestHm = hmOf(q);
      }
      const hm = hmOf(q);
      if (hm > (latestByProvider.get(provider) ?? "")) {
        latestByProvider.set(provider, hm);
      }
    }
  }
  const mobileStampWarning = staleLabels.size > 0;
  const mobileStamp = mobileStampWarning
    ? `${[...staleLabels].join(", ")} chưa có giá mới · đồng/lượng`
    : latestHm
      ? `${latestHm} · đồng/lượng`
      : "đồng/lượng";

  const bestOf = new Map<SilverProduct, BestSilver>();
  for (const product of SILVER_PRODUCTS) {
    const byProv = matrix.get(product) ?? new Map();
    bestOf.set(product, findBestSilverProviders(byProv));
    const spec = SILVER_SPECS[product];
    const best = bestOf.get(product) as BestSilver;
    const rows: SilverBoardRow[] = SILVER_PROVIDERS.map((provider) => {
      const cell = byProv.get(provider);
      const q = cell?.quote ?? null;
      const label = INVESTMENT_PROVIDER_LABEL[provider];
      if (!q) {
        return {
          provider,
          providerLabel: label,
          sub: "Không bán loại này",
          subWarning: false,
          buyText: "—",
          buyDelta: null,
          bestBuy: false,
          sellText: "—",
          sellDelta: null,
          bestSell: false,
          hasQuote: false,
          disabled: true,
          ariaLabel: `${label} không bán ${spec.kindLabel.toLowerCase()} ${spec.sizeLabel}`,
        };
      }
      const held = heldOf(positions, provider, product);
      const time = q.stale ? `giá ${formatQuoteTimestamp(q)}` : hmOf(q);
      const heldPart =
        held > 0 ? `giữ ${formatSilverPieceOrLuong(product, held)} · ` : "";
      return {
        provider,
        providerLabel: label,
        sub: `${heldPart}${time}`,
        subWarning: q.stale,
        buyText: vnd(q.buy),
        buyDelta: formatPriceBoardDelta(cell?.buyDelta ?? null),
        bestBuy: best.bestBuy === provider,
        sellText: vnd(q.sell),
        sellDelta: formatPriceBoardDelta(cell?.sellDelta ?? null),
        bestSell: best.bestSell === provider,
        hasQuote: true,
        disabled: false,
        ariaLabel: `${label} ${spec.kindLabel.toLowerCase()} ${spec.sizeLabel}: mua vào ${vnd(q.buy)}, bán ra ${vnd(q.sell)} đồng một lượng. Bấm để ghi mua`,
      };
    });
    const freshSells = rows.flatMap((r) => {
      const q = byProv.get(r.provider)?.quote;
      return q && !q.stale ? [q.sell] : [];
    });
    const sells =
      freshSells.length > 0
        ? freshSells
        : rows.flatMap((r) => {
            const q = byProv.get(r.provider)?.quote;
            return q ? [q.sell] : [];
          });
    const pieceNote =
      spec.isPiece && sells.length > 0
        ? `1 ${spec.pieceUnit} = ${formatQtyMilli(spec.pieceMilli, "silver")} · rẻ nhất ≈ ${vnd(valueAtPrice(spec.pieceMilli, Math.min(...sells), "silver"))} ₫/${spec.pieceUnit}. Giá trong bảng đã quy về đồng/lượng để so được giữa các quy cách.`
        : null;
    mobileBySpec[product] = { rows, pieceNote };
  }

  const desktopRows: SilverBoardDesktopRow[] = SILVER_PRODUCTS.map(
    (product) => {
      const spec = SILVER_SPECS[product];
      const byProv = matrix.get(product);
      const best = bestOf.get(product) as BestSilver;
      const heldParts = SILVER_PROVIDERS.flatMap((provider) => {
        const held = heldOf(positions, provider, product);
        const name =
          provider === "btmc" ? "BTMC" : INVESTMENT_PROVIDER_LABEL[provider];
        return held > 0
          ? [`giữ ${formatSilverPieceOrLuong(product, held)} ${name}`]
          : [];
      });
      const groups = SILVER_PROVIDERS.map((provider) => {
        const cell = byProv?.get(provider);
        const q = cell?.quote ?? null;
        const held = heldOf(positions, provider, product);
        const make = (side: "buy" | "sell"): SilverBoardCell => {
          const value = q ? (side === "buy" ? q.buy : q.sell) : null;
          return {
            side,
            value,
            valueText: value !== null ? vnd(value) : "—",
            delta: formatPriceBoardDelta(
              (side === "buy" ? cell?.buyDelta : cell?.sellDelta) ?? null,
            ),
            best:
              side === "buy"
                ? best.bestBuy === provider
                : best.bestSell === provider,
            hasQuote: q !== null,
            targetMode: side === "buy" && held > 0 ? "ban" : "mua",
          };
        };
        return {
          provider,
          cells: [make("buy"), make("sell")] as [
            SilverBoardCell,
            SilverBoardCell,
          ],
        };
      });
      return {
        product,
        name: spec.desktopRowLabel,
        heldText: heldParts.join(" · "),
        groups,
      };
    },
  );

  const times = SILVER_PROVIDERS.flatMap((p) => {
    const hm = latestByProvider.get(p);
    return hm ? [`${INVESTMENT_PROVIDER_LABEL[p]} ${hm}`] : [];
  });
  const desktopFooterNote = `Giá quy về đồng/lượng để so được giữa các quy cách (thỏi 0,5 kg = 13⅓ lượng · 1 kg = 26⅔ lượng). — = hãng không bán loại này.${times.length > 0 ? ` Giờ cập nhật: ${times.join(" · ")}.` : ""}`;

  return {
    empty: false,
    emptyMessage: "",
    mobileStamp,
    mobileStampWarning,
    mobileBySpec,
    desktopRows,
    desktopFooterNote,
  };
}
