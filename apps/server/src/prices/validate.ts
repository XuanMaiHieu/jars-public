import type { Quote } from "./types";

export function validateQuote(
  quote: Quote,
  previous?: Quote,
): string | undefined {
  for (const [label, price] of [
    ["mua", quote.buy],
    ["bán", quote.sell],
  ] as const) {
    const silver =
      quote.asset === "silver" || quote.product.startsWith("silver_");
    const min = silver ? 500_000 : 1_000_000;
    const max = silver ? 5_000_000 : 100_000_000;
    if (!Number.isSafeInteger(price) || price < min || price > max)
      return `giá ${label} ngoài khoảng hợp lý`;
  }
  if (quote.buy > quote.sell) return "giá mua lớn hơn giá bán";
  if (
    previous &&
    previous.provider === quote.provider &&
    previous.product === quote.product &&
    Math.abs(quote.sell - previous.sell) / previous.sell > 0.15
  )
    return "giá bán chênh quá 15% so với lần trước";
  return undefined;
}
