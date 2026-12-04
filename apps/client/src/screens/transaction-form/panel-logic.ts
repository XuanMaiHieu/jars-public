/** Khớp KEYPAD_MAX_LENGTH của @jars/ui (không import để logic thuần không kéo react-native). */
const MAX_DIGITS = 12;

function normalizeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits === "" ? "0" : digits;
}

/** "5000000" → "5.000.000"; rỗng ("0") → "" để ô nhập hiện placeholder. */
export function groupDigits(digits: string): string {
  const d = normalizeDigits(digits);
  if (d === "0") return "";
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Văn bản gõ từ bàn phím thật → chuỗi chữ số chuẩn hoá, cắt ở mức tối đa của keypad. */
export function digitsFromText(text: string): string {
  const d = normalizeDigits(text);
  return d.length > MAX_DIGITS ? d.slice(0, MAX_DIGITS) : d;
}
