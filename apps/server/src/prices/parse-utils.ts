import type { Product } from "./types";

export function normalizeName(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

export function classifyProduct(name: string): Product | undefined {
  const normalized = normalizeName(name);
  if (
    /\bsjc\b/.test(normalized) &&
    /mieng/.test(normalized) &&
    !/phi sjc/.test(normalized)
  )
    return "sjc";
  if (/nhan tron/.test(normalized)) return "ring";
  return undefined;
}

export function parsePrice(input: string): number | undefined {
  const digits = input.replace(/[^\d]/g, "");
  if (!digits) return undefined;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : undefined;
}

export function decodeHtml(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_match, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseVnSourceTime(
  input: string,
  includeTime = true,
): string | undefined {
  const date = input.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!date) return undefined;
  const time = includeTime ? input.match(/(\d{1,2}):(\d{2})/) : undefined;
  const day = Number(date[1]);
  const month = Number(date[2]);
  const year = Number(date[3]);
  const hour = Number(time?.[1] ?? 0);
  const minute = Number(time?.[2] ?? 0);
  const check = new Date(Date.UTC(year, month - 1, day, hour - 7, minute));
  if (check.getUTCDate() !== day && check.getUTCDate() !== day - 1)
    return undefined;
  const result = new Date(Date.UTC(year, month - 1, day, hour - 7, minute));
  return result.toISOString();
}
