/** Fold Vietnamese text while preserving UTF-16 length after NFC normalization. */
export function foldVn(s: string): string {
  let result = "";
  for (const char of s.normalize("NFC")) {
    const decomposed = char.normalize("NFD");
    const base =
      char === "đ" || char === "Đ"
        ? "d"
        : decomposed.replace(/[\u0300-\u036f]/g, "");
    const folded = base.toLowerCase();
    if (folded.length === char.length) result += folded;
    else {
      const lower = char.toLowerCase();
      result += lower.length === char.length ? lower : char;
    }
  }
  return result;
}

export function tokenizeSearch(text: string): string[] {
  return foldVn(text).split(/\s+/).filter(Boolean);
}

const MAX_SAFE = Number.MAX_SAFE_INTEGER;
function safePositive(value: number): number[] {
  return Number.isSafeInteger(value) && value > 0 ? [value] : [];
}

/** Parse Vietnamese shorthand amounts into their possible integer VND values. */
export function parseAmountToken(token: string): number[] {
  const value = token.toLowerCase();
  const shorthand = /^(\d+)tr(\d)$/.exec(value);
  if (shorthand) {
    const wholePart = shorthand[1];
    const fractionPart = shorthand[2];
    if (wholePart === undefined || fractionPart === undefined) return [];
    const whole = BigInt(wholePart) * 1_000_000n;
    const fraction = BigInt(fractionPart) * 100_000n;
    const amount = whole + fraction;
    return amount <= BigInt(MAX_SAFE) ? safePositive(Number(amount)) : [];
  }
  const suffix = /^(.*?)(k|tr|m|t)$/.exec(value);
  if (suffix) {
    const raw = suffix[1];
    const multiplier = suffix[2] === "k" ? 1_000 : 1_000_000;
    if (!raw || !/^\d+(?:[.,]\d+)?$/.test(raw)) return [];
    const parts = raw.split(/[.,]/);
    const wholePart = parts[0];
    if (wholePart === undefined) return [];
    const whole = BigInt(wholePart);
    const decimals = parts[1] ?? "";
    const scale = 10n ** BigInt(decimals.length);
    const numerator =
      (whole * scale + BigInt(decimals || "0")) * BigInt(multiplier);
    if (numerator % scale !== 0n) return [];
    const amount = numerator / scale;
    return amount <= BigInt(MAX_SAFE) ? safePositive(Number(amount)) : [];
  }
  if (!/^\d+(?:[.,]\d{3})*$/.test(value)) return [];
  const amount = Number(value.replace(/[.,]/g, ""));
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_SAFE)
    return [];
  return amount < 1_000 ? [amount, amount * 1_000] : [amount];
}

export function matchesText(
  item: { note: string | null; amount: number; categoryName: string },
  tokens: string[],
): boolean {
  const haystack = `${foldVn(item.note ?? "")}\n${foldVn(item.categoryName)}`;
  return tokens.every(
    (token) =>
      haystack.includes(token) || parseAmountToken(token).includes(item.amount),
  );
}

export function highlightRanges(
  original: string,
  text: string,
): { start: number; end: number }[] {
  const normalized = original.normalize("NFC");
  const tokens = tokenizeSearch(text);
  const folded = foldVn(normalized);
  const ranges: { start: number; end: number }[] = [];
  for (const token of tokens) {
    let from = 0;
    while (from <= folded.length - token.length) {
      const start = folded.indexOf(token, from);
      if (start < 0) break;
      ranges.push({ start, end: start + token.length });
      from = start + 1;
    }
  }
  ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: { start: number; end: number }[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end)
      last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}
