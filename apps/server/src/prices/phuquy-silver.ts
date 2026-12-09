import {
  decodeHtml,
  normalizeName,
  parsePrice,
  parseVnSourceTime,
} from "./parse-utils";
import { roundBigInt, silverPricePerLuong } from "./silver-unit";
import type { ParsedPrice, Product } from "./types";

const EXCLUDE_RE =
  /my\s*nghe|trang\s*suc|\bnhan\b|\blac\b|\bvong\b|\bqua\b|thuong\s*hieu\s*khac/;

function stripTags(raw: string): string {
  return decodeHtml(raw.replace(/<[^>]+>/g, " "));
}

function extractPhuQuySilverTime(html: string): string | undefined {
  const t = stripTags(
    html.match(/id=["']last-update-time["'][^>]*>([\s\S]*?)</i)?.[1] ?? "",
  );
  const d = stripTags(
    html.match(/id=["']last-update-date["'][^>]*>([\s\S]*?)</i)?.[1] ?? "",
  );
  if (!t || !d) return undefined;
  return parseVnSourceTime(`${t} ${d}`);
}

function classifyPhuQuySilver(normName: string): Product[] {
  if (!normName.includes("bac") || EXCLUDE_RE.test(normName)) return [];
  if (
    /(?<![\d,.])1\s*kilo|(?<![\d,.])1\s*kg|(?<![\d,.])1000\s*gram/.test(
      normName,
    )
  )
    return ["silver_1kg"];
  if (/(?<![\d,.])0[,.]5\s*kg|(?<![\d,.])500\s*gram/.test(normName))
    return ["silver_500g"];
  const has10 = /(?<![\d,.])10\s*luong/.test(normName);
  const has5 = /(?<![\d,.])5\s*luong/.test(normName);
  if (has10 || has5) {
    const products: Product[] = [];
    if (has5) products.push("silver_5l");
    if (has10) products.push("silver_10l");
    return products;
  }
  if (/(?<![\d,.])1\s*luong/.test(normName)) return ["silver_1l"];
  return [];
}

function normalizeByUnit(
  value: number | undefined,
  unitNorm: string,
  product: Product,
): number | undefined {
  if (value === undefined) return undefined;
  if (unitNorm.includes("luong")) return value;
  if (unitNorm.includes("kg")) return roundBigInt(BigInt(value), 3n, 80n);
  return silverPricePerLuong(value, product);
}

/** Đọc bảng giá bạc trực tiếp từ HTML `https://giabac.phuquygroup.vn/`. */
export function parsePhuQuySilver(html: string): ParsedPrice[] {
  const sourceTime = extractPhuQuySilverTime(html);
  const items: ParsedPrice[] = [];

  for (const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const row = match[1] ?? "";
    if (normalizeName(stripTags(row)).includes("bac thuong hieu khac")) break;

    const cells = [...row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)].map(
      (cell) => ({ attrs: cell[1] ?? "", text: stripTags(cell[2] ?? "") }),
    );
    const name = cells.find((c) => /\bsilver-product-name\b/i.test(c.attrs));
    const unit = cells.find((c) => /\bsilver-unit\b/i.test(c.attrs));
    const buyCell = cells.find((c) => /\bsilver-buy-price\b/i.test(c.attrs));
    const sellCell = cells.find((c) => /\bsilver-sell-price\b/i.test(c.attrs));
    if (!name || (!buyCell && !sellCell)) continue;

    const products = classifyPhuQuySilver(normalizeName(name.text));
    if (products.length === 0) continue;

    const unitNorm = normalizeName(unit?.text ?? "");
    const rawBuy = buyCell ? parsePrice(buyCell.text) : undefined;
    const rawSell = sellCell ? parsePrice(sellCell.text) : undefined;
    for (const product of products) {
      items.push({
        asset: "silver",
        provider: "phuquy",
        product,
        name: name.text,
        buy: normalizeByUnit(rawBuy, unitNorm, product),
        sell: normalizeByUnit(rawSell, unitNorm, product),
        ...(sourceTime ? { sourceTime } : {}),
      });
    }
  }
  return items;
}
