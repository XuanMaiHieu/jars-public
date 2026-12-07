import type { InvestmentView } from "@jars/core";
import { type PricePair, pairKey } from "./price-sources";
import type { Product } from "./types";

export type HoldingLike = Pick<
  InvestmentView,
  "asset" | "provider" | "product" | "heldMilli" | "deletedAt"
>;

/** Tập khoá `provider:product` của các vị thế đang nắm giữ (`heldMilli > 0`). */
export function heldPairKeys(positions: readonly HoldingLike[]): Set<string> {
  const keys = new Set<string>();
  for (const pos of positions) {
    if (pos.deletedAt !== null || pos.heldMilli <= 0) continue;
    keys.add(pairKey({ provider: pos.provider, product: pos.product }));
  }
  return keys;
}

/** Kiểm tra một cặp `(provider, product)` có đang được nắm giữ hay không. */
export function isPairHeld(
  positions: readonly HoldingLike[],
  pair: PricePair,
): boolean {
  return heldPairKeys(positions).has(pairKey(pair));
}

/** Danh sách `product` vàng Phú Quý đang nắm giữ (đã loại trùng, thứ tự ổn định). */
export function heldPhuQuyGoldProducts(
  positions: readonly HoldingLike[],
): Product[] {
  const products = new Set<Product>();
  for (const pos of positions) {
    if (
      pos.deletedAt === null &&
      pos.heldMilli > 0 &&
      pos.asset === "gold" &&
      pos.provider === "phuquy"
    ) {
      products.add(pos.product);
    }
  }
  return [...products].sort();
}
