/**
 * Cỡ chữ số trong thẻ tổng kết theo độ dài chuỗi, để không bị cắt "…" trên màn hẹp
 * (web không có `adjustsFontSizeToFit`). Độ dài tính cả dấu và ký hiệu ₫.
 */

/** Ô Thu nhập / Chi tiêu (cỡ gốc 17), vd "+120.000.000" = 12 ký tự. */
export function statFontSize(length: number): number {
  if (length <= 10) return 17;
  if (length <= 12) return 15;
  if (length <= 14) return 13;
  return 11;
}

/** Số dư (cỡ gốc 34), vd "+112.500.000 ₫" = 14 ký tự. */
export function balanceFontSize(length: number): number {
  if (length <= 14) return 34;
  if (length <= 16) return 30;
  if (length <= 18) return 26;
  return 22;
}
