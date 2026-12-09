import { parseAncaratSilver } from "./ancarat-silver";
import { parseBtmc } from "./btmc";
import { parsePhuQuy } from "./phuquy";
import { parsePhuQuySilver } from "./phuquy-silver";
import { parsePnj } from "./pnj";
import {
  isSilverProduct,
  type PricePair,
  type PriceSource,
  pairKey,
  pairsForProviders,
  pairsForSource,
  sourcesForPairs,
} from "./price-sources";
import type {
  FetchLike,
  ParsedPrice,
  PriceStore,
  Product,
  Provider,
  Quote,
} from "./types";
import { validateQuote } from "./validate";

export const PRICE_URLS: Record<
  "phuquy" | "phuquySilver" | "pnj" | "ancaratSilver",
  string
> = {
  phuquy: "https://phuquygroup.vn/giavang",
  phuquySilver: "https://giabac.phuquygroup.vn/",
  pnj: "https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00",
  ancaratSilver: "https://giabac.ancarat.com/bac",
};
export const btmcUrl = (key: string): string =>
  `https://api.btmc.vn/api/BTMCAPI/getpricebtmc?key=${encodeURIComponent(key)}`;
const HISTORY_URL = "https://phuquygroup.vn/XemLai?date=";
const CACHE_MS = 5 * 60_000;
const FORCE_INTERVAL_MS = 60_000;

export interface PriceResult {
  provider: Provider;
  product: Product;
  quote?: Quote;
  stale?: true;
  error?: string;
}
export interface PriceFetcher {
  getQuotes(options?: {
    providers?: Provider[];
    pairs?: PricePair[];
    force?: boolean;
  }): Promise<{ quotes: PriceResult[]; throttled?: true }>;
}
export interface CreatePriceFetcherOptions {
  fetch: FetchLike;
  now: () => Date;
  store: PriceStore;
  log?: (message: string) => void;
  btmcApiKey?: string;
}
interface CachedResult {
  result?: PriceResult;
  cachedAt: number;
  lastForcedAt?: number;
}

function vnDate(date: Date): string {
  return new Date(date.getTime() + 7 * 60 * 60_000).toISOString().slice(0, 10);
}
function parser(source: PriceSource, body: string): ParsedPrice[] {
  if (source === "phuquy-html") return parsePhuQuy(body).items;
  if (source === "phuquy-silver-html") return parsePhuQuySilver(body);
  if (source === "pnj") return parsePnj(body);
  if (source === "ancarat-silver-html") return parseAncaratSilver(body);
  return parseBtmc(body);
}
function shortError(error: unknown): string {
  if (error instanceof Error)
    return error.name === "AbortError"
      ? "quá thời gian chờ"
      : error.message.slice(0, 120);
  return "lỗi lấy giá";
}
function sourceUrl(source: PriceSource, key: string | undefined): string {
  if (source === "btmc") return btmcUrl(key ?? "");
  if (source === "phuquy-silver-html") return PRICE_URLS.phuquySilver;
  if (source === "ancarat-silver-html") return PRICE_URLS.ancaratSilver;
  return PRICE_URLS[source === "phuquy-html" ? "phuquy" : "pnj"];
}

export function createPriceFetcher({
  fetch,
  now,
  store,
  log,
  btmcApiKey,
}: CreatePriceFetcherOptions): PriceFetcher {
  const cache = new Map<string, CachedResult>();
  let inFlight: Promise<void> | undefined;

  async function request(source: PriceSource): Promise<ParsedPrice[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(sourceUrl(source, btmcApiKey), {
        signal: controller.signal,
        headers: { "user-agent": "Mozilla/5.0" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parser(source, await response.text());
    } finally {
      clearTimeout(timer);
    }
  }
  async function stale(pair: PricePair, error: string): Promise<PriceResult> {
    const quote = await store
      .latest(pair.provider, pair.product)
      .catch(() => undefined);
    return {
      ...pair,
      ...(quote ? { quote, stale: true as const } : {}),
      error,
    };
  }
  // Vàng luôn trả kết quả (kể cả chỉ có lỗi) như trước; quy cách bạc chưa từng có giá
  // thì ẩn — không biết hãng có quy cách đó hay không.
  function cacheResult(pair: PricePair, result: PriceResult, at: Date): void {
    const keep = result.quote !== undefined || !isSilverProduct(pair.product);
    cache.set(pairKey(pair), {
      ...(keep ? { result } : {}),
      cachedAt: at.getTime(),
    });
  }
  async function fetchSource(
    source: PriceSource,
    targets: readonly PricePair[],
    freshInCycle: Set<string>,
  ): Promise<void> {
    const pending = targets.filter((pair) => !freshInCycle.has(pairKey(pair)));
    if (pending.length === 0) return;

    const at = now();
    const notConfigured = source === "btmc" && !btmcApiKey;
    if (notConfigured) {
      for (const pair of pending)
        cacheResult(pair, await stale(pair, "chưa cấu hình BTMC"), at);
      log?.(`${source}: chưa cấu hình BTMC`);
      return;
    }
    let rows: ParsedPrice[];
    try {
      rows = await request(source);
    } catch (error) {
      const message = shortError(error);
      for (const pair of pending)
        cacheResult(pair, await stale(pair, message), at);
      log?.(`${source}: ${message}`);
      return;
    }
    for (const pair of pending) {
      try {
        const row = rows.find(
          (item) =>
            item.product === pair.product &&
            (item.provider ?? pair.provider) === pair.provider,
        );
        if (!row || row.buy === undefined || row.sell === undefined) {
          cacheResult(
            pair,
            await stale(pair, `thiếu dòng giá ${pair.product}`),
            at,
          );
          continue;
        }
        const quote: Quote = {
          ...pair,
          asset: row.asset,
          buy: row.buy,
          sell: row.sell,
          fetchedAt: at.toISOString(),
          ...(row.sourceTime ? { sourceTime: row.sourceTime } : {}),
        };
        const reason = validateQuote(
          quote,
          await store.latest(pair.provider, pair.product),
        );
        let result: PriceResult;
        if (reason) result = await stale(pair, reason);
        else {
          await store.saveDaily(quote, vnDate(at));
          result = { ...pair, quote };
          freshInCycle.add(pairKey(pair));
        }
        cache.set(pairKey(pair), { result, cachedAt: at.getTime() });
      } catch (error) {
        const result = await stale(pair, shortError(error));
        cache.set(pairKey(pair), { result, cachedAt: at.getTime() });
      }
    }
  }

  async function getQuotes(
    options: {
      providers?: Provider[];
      pairs?: PricePair[];
      force?: boolean;
    } = {},
  ): Promise<{ quotes: PriceResult[]; throttled?: true }> {
    const providers = options.providers ?? ["phuquy", "pnj", "btmc"];
    const requestedPairs = options.pairs ?? pairsForProviders(providers);
    const current = now().getTime();
    const due = requestedPairs.filter((pair) => {
      const entry = cache.get(pairKey(pair));
      if (!entry) return true;
      return options.force
        ? current - (entry.lastForcedAt ?? entry.cachedAt) >= FORCE_INTERVAL_MS
        : current - entry.cachedAt >= CACHE_MS;
    });
    if (due.length) {
      const refresh = async () => {
        const freshInCycle = new Set<string>();
        for (const source of sourcesForPairs(due)) {
          const targets = due.filter((pair) =>
            pairsForSource(source).some(
              (provided) => pairKey(provided) === pairKey(pair),
            ),
          );
          // Một response BTMC chứa nhiều cặp; cache tất cả cặp mà source cấp
          // nhưng bỏ qua những cặp đã được nguồn trực tiếp ưu tiên lấy thành công.
          await fetchSource(source, pairsForSource(source), freshInCycle);
          if (options.force)
            for (const pair of targets) {
              const entry = cache.get(pairKey(pair));
              if (entry) entry.lastForcedAt = current;
            }
        }
      };
      inFlight ??= refresh().finally(() => {
        inFlight = undefined;
      });
      await inFlight;
    }
    const quotes = requestedPairs.flatMap((pair) => {
      const result = cache.get(pairKey(pair))?.result;
      return result ? [result] : [];
    });
    return {
      quotes,
      ...(options.force && due.length === 0
        ? { throttled: true as const }
        : {}),
    };
  }
  return { getQuotes };
}

export const phuQuyHistoryUrl = (date: string): string =>
  `${HISTORY_URL}${date}`;
