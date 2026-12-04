import {
  formatVnDate,
  formatVnd,
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentEntry,
  type InvestmentOverview,
  type InvestmentProduct,
  type InvestmentProvider,
  type InvestmentView,
  toVnIso,
} from "@jars/core";
import type { PriceResult } from "../../data/price-api";

export interface ResolvedQuote {
  provider: InvestmentProvider;
  product: InvestmentProduct;
  buy: number;
  sell: number;
  fetchedAt: string;
  sourceTime?: string;
  stale: boolean;
}

/**
 * Chọn quote cho đúng `(provider, product)`, KHÔNG trộn tiệm.
 * Ưu tiên quote từ `/api/investment-prices`; nếu thiếu (vd Android native/offline)
 * thì lấy giá từ vị thế trong `overview`.
 */
export function pickQuoteForPosition(
  quotes: readonly PriceResult[],
  positions: readonly InvestmentView[],
  provider: InvestmentProvider,
  product: InvestmentProduct,
): ResolvedQuote | null {
  const live = quotes.find(
    (q) =>
      q.provider === provider && q.product === product && q.quote !== undefined,
  );
  if (live?.quote) {
    return {
      provider,
      product,
      buy: live.quote.buy,
      sell: live.quote.sell,
      fetchedAt: live.quote.fetchedAt,
      ...(live.quote.sourceTime !== undefined
        ? { sourceTime: live.quote.sourceTime }
        : {}),
      stale: live.stale === true,
    };
  }
  const pos = positions.find(
    (p) => p.provider === provider && p.product === product,
  );
  if (pos?.price) {
    return {
      provider,
      product,
      buy: pos.price.buy,
      sell: pos.price.sell,
      fetchedAt: pos.price.fetchedAt,
      stale: pos.price.stale,
    };
  }
  return null;
}

/** Giá/chỉ điền sẵn theo chiều: Mua = giá bán ra (`sell`), Bán = giá mua vào (`buy`). */
export function prefillPricePerChi(
  mode: "mua" | "ban",
  quote: Pick<ResolvedQuote, "buy" | "sell"> | null,
): number | null {
  if (!quote) return null;
  return mode === "mua" ? quote.sell : quote.buy;
}

function tryFormatVnHhMmDdMm(iso: string | undefined): string | null {
  if (!iso) return null;
  try {
    const time = formatVnDate(iso, "time");
    const ddMm = formatVnDate(iso, "short").slice(0, 5);
    return `${time} ${ddMm}`;
  } catch {
    return null;
  }
}

/**
 * Định dạng thời điểm giá vàng theo giờ `Asia/Ho_Chi_Minh` dạng `"HH:mm dd/MM"`
 * (ưu tiên `sourceTime`, fallback `fetchedAt`). Không bao giờ trả chuỗi ISO thô.
 */
export function formatQuoteTimestamp(q: {
  sourceTime?: string;
  fetchedAt: string;
}): string {
  return (
    tryFormatVnHhMmDdMm(q.sourceTime) ?? tryFormatVnHhMmDdMm(q.fetchedAt) ?? ""
  );
}

/** Dòng gợi ý dưới ô Giá / chỉ ở form Mua, Bán và Sửa. */
export function buildPriceHint(
  mode: "mua" | "ban",
  provider: InvestmentProvider,
  quote: ResolvedQuote | null,
  editingEntry?: Pick<InvestmentEntry, "kind" | "occurredAt"> | null,
): string {
  if (editingEntry) {
    const vnIso = toVnIso(editingEntry.occurredAt);
    const ddMm = `${vnIso.slice(8, 10)}/${vnIso.slice(5, 7)}`;
    const verb = editingEntry.kind === "sell" ? "bán" : "mua";
    return `Giá lúc ${verb} ${ddMm} (giữ nguyên khi sửa, sửa tay được).`;
  }
  if (!quote) {
    return `Chưa có giá ${INVESTMENT_PROVIDER_LABEL[provider]}. Nhập giá/chỉ theo hoá đơn.`;
  }
  const stamp = formatQuoteTimestamp(quote);
  const prefix = mode === "ban" ? "Giá mua vào" : "Giá bán ra";
  const suffix =
    mode === "ban" ? "(giá tiệm trả khi bạn bán)." : "(giá bạn trả khi mua).";
  const staleTag = quote.stale ? " · giá cũ" : "";
  const atPart = stamp ? ` lúc ${stamp}` : "";
  return `${prefix} ${INVESTMENT_PROVIDER_LABEL[provider]}${atPart}${staleTag} ${suffix}`;
}

/** Dòng phụ trên thẻ radio chọn tiệm ở form Desktop (`"bán ra 14.050.000 · 14:20"`). */
export function formatShopRadioPrice(
  mode: "mua" | "ban",
  quote: ResolvedQuote | null,
): string {
  if (!quote) return "Chưa có giá";
  const val = mode === "ban" ? quote.buy : quote.sell;
  const label = mode === "ban" ? "mua vào" : "bán ra";
  const vndText = formatVnd(val, { symbol: false });
  const stamp = formatQuoteTimestamp(quote);
  const timePart = stamp ? ` · ${stamp.slice(0, 5)}` : "";
  return `${label} ${vndText}${timePart}`;
}

export interface BannerShopPrice {
  provider: InvestmentProvider;
  providerLabel: string;
  timeLabel: string;
  stale: boolean;
}

export interface PriceStatusBannerModel {
  warning: boolean;
  stale: boolean;
  canRetry: boolean;
  providerLabel: string;
  timeLabel: string;
  message: string;
}

export interface PriceStatusOptions {
  canRefreshPrices?: boolean;
  priceError?: boolean;
}

function formatShopTimes(shops: readonly BannerShopPrice[]): string {
  return shops.map((s) => `${s.providerLabel} lúc ${s.timeLabel}`).join(" · ");
}

function collectHeldShopPrices(
  heldPositions: readonly InvestmentView[],
  quotes: readonly PriceResult[],
): BannerShopPrice[] {
  const seen = new Set<InvestmentProvider>();
  const providers: InvestmentProvider[] = [];
  for (const p of heldPositions) {
    if (!seen.has(p.provider)) {
      seen.add(p.provider);
      providers.push(p.provider);
    }
  }

  return providers.map((provider) => {
    const provPositions = heldPositions.filter((p) => p.provider === provider);
    const evaluated = provPositions.map((pos) => {
      const liveMatch = quotes.find(
        (q) =>
          q.provider === pos.provider &&
          q.product === pos.product &&
          q.quote !== undefined,
      );
      const matchingResult = quotes.find(
        (q) => q.provider === pos.provider && q.product === pos.product,
      );
      const quoteSource =
        liveMatch?.quote ??
        (pos.price ? { fetchedAt: pos.price.fetchedAt } : null);
      const timeLabel = quoteSource ? formatQuoteTimestamp(quoteSource) : "";
      const stale = pos.price?.stale === true || matchingResult?.stale === true;
      return { timeLabel, stale };
    });

    const staleItems = evaluated.filter((item) => item.stale);
    const isStale = staleItems.length > 0;
    const picked =
      (isStale
        ? staleItems.find((item) => item.timeLabel !== "")
        : undefined) ?? evaluated.find((item) => item.timeLabel !== "");

    return {
      provider,
      providerLabel: INVESTMENT_PROVIDER_LABEL[provider],
      timeLabel: picked?.timeLabel ?? "",
      stale: isStale,
    };
  });
}

function buildFallbackBanner(
  overview: InvestmentOverview,
  quotes: readonly PriceResult[],
  canRefresh: boolean,
  hasError: boolean,
): PriceStatusBannerModel | null {
  const priced = overview.positions.find((p) => p.price !== null);
  const fallbackLive = quotes.find((q) => q.quote !== undefined);
  const targetProvider = priced?.provider ?? fallbackLive?.provider ?? "phuquy";
  const providerLabel = INVESTMENT_PROVIDER_LABEL[targetProvider];

  const matchingLive =
    (priced
      ? quotes.find(
          (q) =>
            q.provider === priced.provider &&
            q.product === priced.product &&
            q.quote !== undefined,
        )
      : undefined) ??
    quotes.find((q) => q.provider === targetProvider && q.quote !== undefined);

  const quoteSource =
    matchingLive?.quote ??
    (priced?.price ? { fetchedAt: priced.price.fetchedAt } : null);
  const stamp = quoteSource ? formatQuoteTimestamp(quoteSource) : "";

  if (!canRefresh) {
    if (!stamp) {
      return {
        warning: false,
        stale: false,
        canRetry: false,
        providerLabel,
        timeLabel: "",
        message: "Giá cập nhật qua đồng bộ.",
      };
    }
    if (priced?.price?.stale) {
      return {
        warning: true,
        stale: true,
        canRetry: false,
        providerLabel,
        timeLabel: stamp,
        message: `${providerLabel} chưa có giá mới (lúc ${stamp}). Giá cập nhật qua đồng bộ.`,
      };
    }
    return {
      warning: false,
      stale: false,
      canRetry: false,
      providerLabel,
      timeLabel: stamp,
      message: `Giá ${providerLabel} lúc ${stamp} · Giá cập nhật qua đồng bộ.`,
    };
  }

  if (hasError) {
    return {
      warning: true,
      stale: false,
      canRetry: true,
      providerLabel,
      timeLabel: stamp,
      message: stamp
        ? `Không lấy được giá mới — đang dùng giá đã lưu (${providerLabel} lúc ${stamp}).`
        : "Không lấy được giá mới — đang dùng giá đã lưu.",
    };
  }

  if (!stamp) return null;

  const anyStale =
    overview.positions.some((p) => p.price?.stale === true) ||
    quotes.some((q) => q.stale === true);

  if (anyStale) {
    return {
      warning: true,
      stale: true,
      canRetry: true,
      providerLabel,
      timeLabel: stamp,
      message: `${providerLabel} chưa trả giá mới. Đang dùng giá lúc ${stamp}.`,
    };
  }
  return {
    warning: false,
    stale: false,
    canRetry: false,
    providerLabel,
    timeLabel: stamp,
    message: `Giá ${providerLabel} lúc ${stamp}. Vàng tính theo giá mua vào (giá tiệm trả khi bạn bán lại).`,
  };
}

export function buildPriceStatusBanner(
  overview: InvestmentOverview,
  quotes: readonly PriceResult[],
  opts?: PriceStatusOptions,
): PriceStatusBannerModel | null {
  const canRefresh = opts?.canRefreshPrices ?? true;
  const allQuotesFailed =
    quotes.length > 0 &&
    quotes.every((q) => q.quote === undefined && q.error !== undefined);
  const hasError = canRefresh && (opts?.priceError === true || allQuotesFailed);

  const heldPositions = overview.positions.filter((p) => p.heldMilli > 0);
  if (heldPositions.length === 0) {
    return buildFallbackBanner(overview, quotes, canRefresh, hasError);
  }

  const shops = collectHeldShopPrices(heldPositions, quotes);
  const pricedShops = shops.filter((s) => s.timeLabel !== "");
  const staleShops = pricedShops.filter((s) => s.stale);
  const primary = pricedShops[0] ?? shops[0];
  const providerLabel = primary
    ? primary.providerLabel
    : INVESTMENT_PROVIDER_LABEL.phuquy;
  const timeLabel = pricedShops[0]?.timeLabel ?? "";

  if (!canRefresh) {
    if (pricedShops.length === 0) {
      return {
        warning: false,
        stale: false,
        canRetry: false,
        providerLabel,
        timeLabel: "",
        message: "Giá cập nhật qua đồng bộ.",
      };
    }
    if (staleShops.length > 0) {
      const single = staleShops[0];
      const message =
        staleShops.length === 1 && single
          ? `${single.providerLabel} chưa có giá mới (lúc ${single.timeLabel}). Giá cập nhật qua đồng bộ.`
          : `${staleShops.map((s) => s.providerLabel).join(", ")} chưa có giá mới (${formatShopTimes(staleShops)}). Giá cập nhật qua đồng bộ.`;
      return {
        warning: true,
        stale: true,
        canRetry: false,
        providerLabel,
        timeLabel,
        message,
      };
    }
    return {
      warning: false,
      stale: false,
      canRetry: false,
      providerLabel,
      timeLabel,
      message: `Giá ${formatShopTimes(pricedShops)} · Giá cập nhật qua đồng bộ.`,
    };
  }

  if (hasError) {
    return {
      warning: true,
      stale: false,
      canRetry: true,
      providerLabel,
      timeLabel,
      message:
        pricedShops.length > 0
          ? `Không lấy được giá mới — đang dùng giá đã lưu (${formatShopTimes(pricedShops)}).`
          : "Không lấy được giá mới — đang dùng giá đã lưu.",
    };
  }

  if (pricedShops.length === 0) return null;

  if (staleShops.length > 0) {
    const single = staleShops[0];
    const message =
      staleShops.length === 1 && single
        ? `${single.providerLabel} chưa trả giá mới. Đang dùng giá lúc ${single.timeLabel}.`
        : `${staleShops.map((s) => s.providerLabel).join(", ")} chưa trả giá mới. Đang dùng giá ${formatShopTimes(staleShops)}.`;
    return {
      warning: true,
      stale: true,
      canRetry: true,
      providerLabel,
      timeLabel,
      message,
    };
  }

  return {
    warning: false,
    stale: false,
    canRetry: false,
    providerLabel,
    timeLabel,
    message: `Giá ${formatShopTimes(pricedShops)}. Vàng tính theo giá mua vào (giá tiệm trả khi bạn bán lại).`,
  };
}
