/**
 * Cỡ chữ số tiền theo độ dài chuỗi (web không có `adjustsFontSizeToFit`).
 * Các mốc lấy từ canvas V2Form: 52 / 44 / 36 / 30; "Không hợp lệ" dùng cỡ riêng.
 */
export const AMOUNT_SIZE_STEPS = [
  { maxLength: 9, size: 52 },
  { maxLength: 12, size: 44 },
  { maxLength: 14, size: 36 },
] as const;

export const AMOUNT_SIZE_MIN = 30;
export const AMOUNT_INVALID_SIZE = 28;

/** `length` là độ dài chuỗi hiển thị gồm cả dấu, vd "−28.000" = 7. */
export function amountFontSize(length: number): number {
  for (const step of AMOUNT_SIZE_STEPS) {
    if (length <= step.maxLength) return step.size;
  }
  return AMOUNT_SIZE_MIN;
}
