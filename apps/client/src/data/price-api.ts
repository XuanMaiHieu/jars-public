import type { InvestmentProduct, InvestmentProvider } from "@jars/core";
import type { QueryClient } from "@tanstack/react-query";
import { resolveApiBaseUrl } from "./backend";
import { errorFromResponse, NetworkError } from "./errors";
import { invalidateInvestmentQueries } from "./query-keys";

export const investmentPricesKey = ["investment-prices"] as const;
export const INVESTMENT_PRICES_RETRY = 1;
export const INVESTMENT_PRICES_STALE_TIME_MS = 5 * 60 * 1000;

export interface PriceQuote {
  provider: InvestmentProvider;
  product: InvestmentProduct;
  buy: number;
  sell: number;
  fetchedAt: string;
  sourceTime?: string;
}

export interface PriceResult {
  provider: InvestmentProvider;
  product: InvestmentProduct;
  quote?: PriceQuote;
  stale?: true;
  error?: string;
}

export interface InvestmentPricesResponse {
  quotes: PriceResult[];
  throttled?: true;
}

export interface PriceApiOptions {
  baseUrl?: string;
  fetch?: typeof fetch;
}

function defaultBaseUrl(): string {
  return resolveApiBaseUrl({
    // Literal `process.env.EXPO_PUBLIC_*` so Metro inlines it.
    envUrl: process.env.EXPO_PUBLIC_API_URL,
    dev: typeof __DEV__ !== "undefined" ? __DEV__ : false,
    origin: globalThis.location?.origin,
  });
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const PROVIDERS: readonly unknown[] = ["phuquy", "pnj", "btmc", "ancarat"];
const PRODUCTS: readonly unknown[] = [
  "ring",
  "sjc",
  "silver_1l",
  "silver_5l",
  "silver_10l",
  "silver_500g",
  "silver_1kg",
];

function isProvider(v: unknown): v is InvestmentProvider {
  return PROVIDERS.includes(v);
}

function isProduct(v: unknown): v is InvestmentProduct {
  return PRODUCTS.includes(v);
}

function parseQuote(raw: unknown): PriceQuote | undefined {
  if (!isPlainRecord(raw)) return undefined;
  if (
    !isProvider(raw.provider) ||
    !isProduct(raw.product) ||
    typeof raw.buy !== "number" ||
    typeof raw.sell !== "number" ||
    typeof raw.fetchedAt !== "string"
  ) {
    return undefined;
  }
  return {
    provider: raw.provider,
    product: raw.product,
    buy: raw.buy,
    sell: raw.sell,
    fetchedAt: raw.fetchedAt,
    ...(typeof raw.sourceTime === "string"
      ? { sourceTime: raw.sourceTime }
      : {}),
  };
}

function parsePriceResult(raw: unknown): PriceResult | null {
  if (!isPlainRecord(raw)) return null;
  if (!isProvider(raw.provider) || !isProduct(raw.product)) return null;
  const quote = parseQuote(raw.quote);
  return {
    provider: raw.provider,
    product: raw.product,
    ...(quote ? { quote } : {}),
    ...(raw.stale === true ? { stale: true as const } : {}),
    ...(typeof raw.error === "string" ? { error: raw.error } : {}),
  };
}

function parsePricesResponse(raw: unknown): InvestmentPricesResponse {
  if (!isPlainRecord(raw) || !Array.isArray(raw.quotes)) {
    return { quotes: [] };
  }
  const quotes: PriceResult[] = [];
  for (const item of raw.quotes) {
    const parsed = parsePriceResult(item);
    if (parsed) quotes.push(parsed);
  }
  return {
    quotes,
    ...(raw.throttled === true ? { throttled: true as const } : {}),
  };
}

async function requestPrices(
  path: string,
  method: "GET" | "POST",
  opts?: PriceApiOptions,
): Promise<InvestmentPricesResponse> {
  const baseUrl = (opts?.baseUrl ?? defaultBaseUrl()).replace(/\/+$/, "");
  const fetchFn = opts?.fetch ?? globalThis.fetch;
  let res: Response;
  try {
    res = await fetchFn(`${baseUrl}${path}`, { method });
  } catch (cause) {
    throw new NetworkError(cause);
  }
  if (!res.ok) {
    throw await errorFromResponse(res);
  }
  const body: unknown = await res.json();
  return parsePricesResponse(body);
}

/** `GET /api/investment-prices` — lấy giá vàng cache 5 phút trên server. */
export function fetchInvestmentPrices(
  opts?: PriceApiOptions,
): Promise<InvestmentPricesResponse> {
  return requestPrices("/api/investment-prices", "GET", opts);
}

/** `POST /api/investment-prices/refresh` — làm mới giá vàng (chặn < 60s → `throttled: true`). */
export function refreshInvestmentPrices(
  opts?: PriceApiOptions,
): Promise<InvestmentPricesResponse> {
  return requestPrices("/api/investment-prices/refresh", "POST", opts);
}

/** Tuỳ chọn React Query cho giá vàng hiện tại (`retry: 1`, không gọi HTTP khi `!canRefresh`). */
export function investmentPricesQueryOptions(
  qc: Pick<QueryClient, "invalidateQueries">,
  opts: {
    canRefresh: boolean;
    fetchPrices?: () => Promise<InvestmentPricesResponse>;
  },
) {
  return {
    queryKey: investmentPricesKey,
    retry: INVESTMENT_PRICES_RETRY,
    staleTime: INVESTMENT_PRICES_STALE_TIME_MS,
    queryFn: async (): Promise<InvestmentPricesResponse> => {
      if (!opts.canRefresh) return { quotes: [] };
      const res = await (opts.fetchPrices ?? fetchInvestmentPrices)();
      if (res.quotes.some((q) => q.quote !== undefined)) {
        void invalidateInvestmentQueries(qc);
        void qc.invalidateQueries({ queryKey: ["asset-prices"] });
      }
      return res;
    },
  };
}

/** Kết quả toast sau thao tác làm mới giá: `"none"` trên Android/local. */
export function refreshPricesToastAction(
  canRefresh: boolean,
  res: InvestmentPricesResponse,
): "none" | "throttled" | "updated" {
  if (!canRefresh) return "none";
  if (res.throttled) return "throttled";
  return "updated";
}
