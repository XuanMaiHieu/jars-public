import type { LocalDataService } from "@jars/core";
import type { PriceStore, Product, Provider, Quote } from "./types";

export function createPriceStore(options: {
  service: LocalDataService;
  onWrite?: () => void;
}): PriceStore {
  const { service, onWrite } = options;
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
      return row
        ? {
            asset: row.product.startsWith("silver_") ? "silver" : "gold",
            provider: row.provider,
            product: row.product,
            buy: row.buy,
            sell: row.sell,
            fetchedAt: row.fetchedAt,
          }
        : undefined;
    },
    async saveDaily(quote: Quote, date: string) {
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
