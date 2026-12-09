import type { Product } from "./types";

/** Làm tròn nửa lên số nguyên VND bằng BigInt, không dùng số thực. */
export function roundBigInt(a: bigint, b: bigint, d: bigint): number {
  return Number((a * b * 2n + d) / (d * 2n));
}

/** Quy đổi giá bạc từ đơn vị sản phẩm sang VND/lượng (1 lượng = 37,5g). */
export function silverPricePerLuong(value: number, product: Product): number {
  if (product === "silver_1l") return value;
  if (product === "silver_5l") return roundBigInt(BigInt(value), 1n, 5n);
  if (product === "silver_10l") return roundBigInt(BigInt(value), 1n, 10n);
  if (product === "silver_500g") return roundBigInt(BigInt(value), 3n, 40n);
  if (product === "silver_1kg") return roundBigInt(BigInt(value), 3n, 80n);
  return value;
}
