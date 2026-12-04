export type Provider = "phuquy" | "pnj" | "btmc" | "ancarat";
export type Product =
  | "ring"
  | "sjc"
  | "silver_1l"
  | "silver_5l"
  | "silver_10l"
  | "silver_500g"
  | "silver_1kg";
export type Asset = "gold" | "silver";

export interface Quote {
  asset?: Asset;
  provider: Provider;
  product: Product;
  buy: number;
  sell: number;
  fetchedAt: string;
  sourceTime?: string;
}

export interface PriceStore {
  latest(provider: Provider, product: Product): Promise<Quote | undefined>;
  saveDaily(quote: Quote, date: string): Promise<void>;
  has(provider: Provider, product: Product, date: string): Promise<boolean>;
}

export interface FetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init?: RequestInit,
) => Promise<FetchResponse>;

export interface ParsedPrice {
  asset: Asset;
  provider?: Provider;
  product: Product;
  name: string;
  buy: number | undefined;
  sell: number | undefined;
  sourceTime?: string;
}
