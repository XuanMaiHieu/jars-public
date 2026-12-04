import type { Product, Provider } from "./types";

export type PricePair = Readonly<{ provider: Provider; product: Product }>;
export type PriceSource = "phuquy-html" | "pnj" | "btmc";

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

const sourcePairs: Readonly<Record<PriceSource, readonly PricePair[]>> = {
  "phuquy-html": pairs("phuquy", goldProducts),
  pnj: pairs("pnj", goldProducts),
  btmc: [
    ...pairs("btmc", goldProducts),
    ...pairs("phuquy", silverProducts),
    ...pairs("btmc", silverProducts),
    ...pairs("ancarat", silverProducts),
  ],
};

export function pairsForProviders(providers: readonly Provider[]): PricePair[] {
  const requested = new Set(providers);
  return Object.values(sourcePairs)
    .flat()
    .filter((pair) => requested.has(pair.provider));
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
