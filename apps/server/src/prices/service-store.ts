import type { LocalDataService } from "@jars/core";
import { isPairHeld } from "./price-retention";
import { pairKey } from "./price-sources";
import type { PriceStore, Product, Provider, Quote } from "./types";

type DatedQuote = Readonly<{ date: string; quote: Quote }>;

function isNewerDatedQuote(
  candidate: DatedQuote,
  current: DatedQuote,
): boolean {
  return (
    candidate.date > current.date ||
    (candidate.date === current.date &&
      candidate.quote.fetchedAt >= current.quote.fetchedAt)
  );
}

export function createPriceStore(options: {
  service: LocalDataService;
  onWrite?: () => void;
}): PriceStore {
  const { service, onWrite } = options;
  const memoryLatest = new Map<string, DatedQuote>();

  return {
    async latest(provider: Provider, product: Product) {
      const rows = await service.listAssetPrices({ provider, product });
      const row = rows.reduce<(typeof rows)[number] | undefined>(
        (latest, candidate) =>
          !latest ||
          candidate.date > latest.date ||
          (candidate.date === latest.date &&
            candidate.fetchedAt > latest.fetchedAt)
            ? candidate
            : latest,
        undefined,
      );
      const dbEntry: DatedQuote | undefined = row
        ? {
            date: row.date,
            quote: {
              asset: row.product.startsWith("silver_") ? "silver" : "gold",
              provider: row.provider,
              product: row.product,
              buy: row.buy,
              sell: row.sell,
              fetchedAt: row.fetchedAt,
            },
          }
        : undefined;
      const memEntry = memoryLatest.get(pairKey({ provider, product }));
      if (dbEntry && memEntry) {
        return isNewerDatedQuote(memEntry, dbEntry)
          ? memEntry.quote
          : dbEntry.quote;
      }
      return (memEntry ?? dbEntry)?.quote;
    },
    async saveDaily(quote: Quote, date: string) {
      // Luôn giữ bản ngày mới nhất trong RAM để validateQuote & fallback stale hoạt động cho mọi mã.
      const key = pairKey(quote);
      const next: DatedQuote = { date, quote };
      const prev = memoryLatest.get(key);
      if (!prev || isNewerDatedQuote(next, prev)) {
        memoryLatest.set(key, next);
      }

      const positions = await service.listInvestments();
      if (!isPairHeld(positions, quote)) return;

      await service.upsertAssetPrice({
        provider: quote.provider,
        product: quote.product,
        date,
        buy: quote.buy,
        sell: quote.sell,
        fetchedAt: quote.fetchedAt,
      });
      onWrite?.();
    },
    async has(provider: Provider, product: Product, date: string) {
      const rows = await service.listAssetPrices({
        provider,
        product,
        from: date,
        to: date,
      });
      return rows.length > 0;
    },
  };
}
