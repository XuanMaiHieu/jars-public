export interface FormatVndOptions {
  sign?: "auto" | "always" | "never";
  symbol?: boolean;
}

const MINUS_SIGN = "\u2212"; // − (U+2212)
const VND_SYMBOL = " \u20ab"; // " ₫"

/**
 * Định dạng số tiền VND (số nguyên an toàn) thành chuỗi hiển thị.
 * Không dùng Intl/toLocaleString để đảm bảo đồng nhất giữa Node và Hermes.
 */
export function formatVnd(amount: number, opts?: FormatVndOptions): string {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(
      `Invalid VND amount: expected safe integer, got ${String(amount)}`,
    );
  }

  const signMode = opts?.sign ?? "auto";
  const showSymbol = opts?.symbol ?? true;

  const absDigits = String(Math.abs(amount));
  const grouped = absDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  let prefix = "";
  if (signMode === "always") {
    if (amount > 0) {
      prefix = "+";
    } else if (amount < 0) {
      prefix = MINUS_SIGN;
    }
  } else if (signMode === "auto") {
    if (amount < 0) {
      prefix = MINUS_SIGN;
    }
  }

  const suffix = showSymbol ? VND_SYMBOL : "";
  return `${prefix}${grouped}${suffix}`;
}

const VND_INPUT_REGEX = /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/;

/**
 * Phân tích chuỗi tiền người dùng nhập thành số nguyên VND (>= 0).
 * Trả về null nếu chuỗi rỗng, âm, thập phân, chứa ký tự lạ hoặc vượt MAX_SAFE_INTEGER.
 */
export function parseVndInput(text: string): number | null {
  const trimmed = text.trim();
  if (!VND_INPUT_REGEX.test(trimmed)) {
    return null;
  }

  const digitsOnly = trimmed.replace(/\./g, "");
  const value = Number(digitsOnly);
  if (!Number.isSafeInteger(value) || value < 0) {
    return null;
  }

  return value;
}
