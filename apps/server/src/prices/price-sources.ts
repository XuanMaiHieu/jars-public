import type { Product, Provider } from "./types";

export type PricePair = Readonly<{ provider: Provider; product: Product }>;
export type PriceSource =
  | "phuquy-html"
  | "phuquy-silver-html"
  | "pnj"
  | "ancarat-silver-html"
  | "btmc";

const goldProducts = ["ring", "sjc"] as const satisfies readonly Product[];
const silverProducts = [
  "silver_1l",
  "silver_5l",
  "silver_10l",
  "silver_500g",
  "silver_1kg",
] as const satisfies readonly Product[];
export const isSilverProduct = (product: Product): boolean =>
  (silverProducts as readonly Product[]).includes(product);
const pairs = (provider: Provider, products: readonly Product[]): PricePair[] =>
  products.map((product) => ({ provider, product }));

// Nguồn trực tiếp đứng trước `btmc` để ưu tiên giá chính chủ và chỉ fallback về BTMC khi thiếu/lỗi.
const sourcePairs: Readonly<Record<PriceSource, readonly PricePair[]>> = {
  "phuquy-html": pairs("phuquy", goldProducts),
  "phuquy-silver-html": pairs("phuquy", silverProducts),
  pnj: pairs("pnj", goldProducts),
  "ancarat-silver-html": pairs("ancarat", silverProducts),
  btmc: [
    ...pairs("btmc", goldProducts),
    ...pairs("phuquy", silverProducts),
    ...pairs("btmc", silverProducts),
    ...pairs("ancarat", silverProducts),
  ],
};

export function pairsForProviders(providers: readonly Provider[]): PricePair[] {
  const requested = new Set(providers);
  const seen = new Set<string>();
  const out: PricePair[] = [];
  for (const pair of Object.values(sourcePairs).flat()) {
    if (!requested.has(pair.provider)) continue;
    const key = pairKey(pair);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(pair);
  }
  return out;
}
export function pairsForSource(source: PriceSource): readonly PricePair[] {
  return sourcePairs[source];
}
export function sourcesForPairs(pairs: readonly PricePair[]): PriceSource[] {
  const wanted = new Set(pairs.map(pairKey));
  return (Object.keys(sourcePairs) as PriceSource[]).filter((source) =>
    sourcePairs[source].some((pair) => wanted.has(pairKey(pair))),
  );
}
export function pairKey(pair: PricePair): string {
  return `${pair.provider}:${pair.product}`;
}
