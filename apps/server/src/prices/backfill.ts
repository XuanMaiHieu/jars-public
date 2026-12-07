import { PRICE_URLS, phuQuyHistoryUrl } from "./fetcher";
import { parsePhuQuy } from "./phuquy";
import type { FetchLike, PriceStore, Product, Quote } from "./types";
import { validateQuote } from "./validate";

const DEFAULT_PRODUCTS: readonly Product[] = ["ring", "sjc"];
function addDays(key: string, count: number): string {
  const [year, month, day] = key.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined)
    throw new Error("ngày phải theo YYYY-MM-DD");
  return new Date(Date.UTC(year, month - 1, day + count))
    .toISOString()
    .slice(0, 10);
}

export async function backfillPhuQuy(options: {
  fetch: FetchLike;
  store: PriceStore;
  from: string;
  to: string;
  products?: readonly Product[];
  sleep: (ms: number) => Promise<void>;
}): Promise<{ fetched: number; errors: number }> {
  const { fetch, store, from, to, sleep } = options;
  const targetProducts = options.products ?? DEFAULT_PRODUCTS;
  if (targetProducts.length === 0) return { fetched: 0, errors: 0 };
  let fetched = 0;
  let errors = 0;
  let previousRequest = Number.NEGATIVE_INFINITY;
  const today = new Date().toISOString().slice(0, 10);
  for (let date = from; date <= to && date <= today; date = addDays(date, 1)) {
    const missing: Product[] = [];
    for (const product of targetProducts)
      if (!(await store.has("phuquy", product, date))) missing.push(product);
    if (!missing.length) continue;
    const delay = 1000 - (Date.now() - previousRequest);
    if (previousRequest !== Number.NEGATIVE_INFINITY && delay > 0)
      await sleep(delay);
    previousRequest = Date.now();
    try {
      const response = await fetch(phuQuyHistoryUrl(date), {
        headers: { "user-agent": "Mozilla/5.0" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const parsed = parsePhuQuy(await response.text());
      const observedDate = parsed.sourceTime
        ? new Date(Date.parse(parsed.sourceTime) + 7 * 60 * 60_000)
            .toISOString()
            .slice(0, 10)
        : undefined;
      if (observedDate !== date) throw new Error("không có giá ngày yêu cầu");
      for (const product of missing) {
        const row = parsed.items.find((item) => item.product === product);
        if (!row || row.buy === undefined || row.sell === undefined)
          throw new Error(`thiếu dòng ${product}`);
        const quote: Quote = {
          provider: "phuquy",
          product,
          buy: row.buy,
          sell: row.sell,
          fetchedAt: new Date().toISOString(),
          ...(row.sourceTime ? { sourceTime: row.sourceTime } : {}),
        };
        const previous = await store.latest("phuquy", product);
        const problem = validateQuote(quote, previous);
        if (problem) throw new Error(problem);
        await store.saveDaily(quote, date);
      }
      fetched += 1;
    } catch {
      errors += 1;
    }
  }
  return { fetched, errors };
}

export const phuQuyCurrentUrl = PRICE_URLS.phuquy;
