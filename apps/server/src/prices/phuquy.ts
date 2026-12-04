import {
  classifyProduct,
  decodeHtml,
  parsePrice,
  parseVnSourceTime,
} from "./parse-utils";
import type { ParsedPrice } from "./types";

export interface PhuQuyResult {
  items: ParsedPrice[];
  sourceTime?: string;
}

export function parsePhuQuy(html: string): PhuQuyResult {
  const items: ParsedPrice[] = [];
  for (const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const row = match[1] ?? "";
    const cells = [...row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)].map(
      (cell) => ({
        attrs: cell[1] ?? "",
        text: decodeHtml((cell[2] ?? "").replace(/<[^>]+>/g, " ")),
      }),
    );
    const buy = cells.find((cell) => /\bbuy-price\b/i.test(cell.attrs));
    const sell = cells.find((cell) => /\bsell-price\b/i.test(cell.attrs));
    const name = cells.find(
      (cell) => cell !== buy && cell !== sell && cell.text,
    );
    if (!name || (!buy && !sell)) continue;
    const product = classifyProduct(name.text);
    if (!product) continue;
    items.push({
      product,
      asset: "gold",
      name: name.text,
      buy: buy ? parsePrice(buy.text) : undefined,
      sell: sell ? parsePrice(sell.text) : undefined,
    });
  }
  const heading = decodeHtml(
    html.match(
      /class=["'][^"']*\bupdate-time\b[^"']*["'][^>]*>([\s\S]*?)</i,
    )?.[1] ?? "",
  );
  const sourceTime = parseVnSourceTime(heading);
  return {
    items: items.map((item) => ({
      ...item,
      ...(sourceTime ? { sourceTime } : {}),
    })),
    ...(sourceTime ? { sourceTime } : {}),
  };
}
