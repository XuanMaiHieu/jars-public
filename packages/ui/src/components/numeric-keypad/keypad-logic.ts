/** Phím trên bàn phím số: 1–9, 000, 0, xoá lùi. Thứ tự = thứ tự hiển thị (lưới 3 cột). */
export const KEYPAD_KEYS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "000",
  "0",
  "backspace",
] as const;

export type KeypadKey = (typeof KEYPAD_KEYS)[number];

/** 12 chữ số = tối đa 999.999.999.999 ₫, vẫn là số nguyên an toàn. */
export const KEYPAD_MAX_LENGTH = 12;

/** Giữ lại chữ số, bỏ số 0 đứng đầu; rỗng → "0". */
export function normalizeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits === "" ? "0" : digits;
}

/**
 * Áp một phím vào chuỗi chữ số hiện tại và trả chuỗi mới (luôn đã chuẩn hoá).
 * - "0" là trạng thái rỗng: bấm số thay thế nó, bấm `0`/`000` không đổi gì.
 * - Quá `maxLength` chữ số → bỏ qua cả lần bấm (giữ nguyên giá trị, như canvas).
 * - Backspace xoá chữ số cuối; hết chữ số → "0".
 * Người gọi đổi sang số bằng `parseVndInput(value)` (`@jars/core`).
 */
export function applyKeypadKey(
  value: string,
  key: KeypadKey,
  maxLength: number = KEYPAD_MAX_LENGTH,
): string {
  const current = normalizeDigits(value);
  if (key === "backspace") {
    return normalizeDigits(current.slice(0, -1));
  }
  const base = current === "0" ? "" : current;
  const next = normalizeDigits(base + key);
  return next.length > maxLength ? current : next;
}
