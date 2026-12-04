import { normalizeDigits } from "../numeric-keypad/keypad-logic";

export type AmountType = "income" | "expense";

/** Dấu trừ thật (U+2212), cùng ký tự với `formatVnd` của @jars/core. */
export const MINUS_SIGN = "−";
export const VND_SUFFIX = "₫"; // ₫

/** "28000" → "28.000". Nhận chuỗi chữ số thô từ bàn phím; rỗng/không hợp lệ → "0". */
export function groupDigits(digits: string): string {
  return normalizeDigits(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function signFor(type: AmountType): string {
  return type === "income" ? "+" : MINUS_SIGN;
}

/** Chuỗi hiển thị số tiền có dấu, vd "−28.000" / "+15.000.000" (chưa gồm "₫"). */
export function formatSignedDigits(digits: string, type: AmountType): string {
  return `${signFor(type)}${groupDigits(digits)}`;
}
