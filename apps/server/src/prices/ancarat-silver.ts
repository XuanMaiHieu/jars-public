import {
  decodeHtml,
  normalizeName,
  parsePrice,
  parseVnSourceTime,
} from "./parse-utils";
import { silverPricePerLuong } from "./silver-unit";
import type { ParsedPrice, Product } from "./types";

const EXCLUDE_GROUP_RE =
  /ban\s*atm|my\s*nghe|qua\s*tang|trang\s*suc|thu\s*mua|thuong\s*hieu\s*khac|ngan\s*bao/;

function stripTags(raw: string): string {
  return decodeHtml(raw.replace(/<[^>]+>/g, " "));
}

function extractAncaratSilverTime(html: string): string | undefined {
  const t = stripTags(
    html.match(/id=["']hupdTime["'][^>]*>([\s\S]*?)</i)?.[1] ?? "",
  );
  const d = stripTags(
    html.match(/id=["']hupdDate["'][^>]*>([\s\S]*?)</i)?.[1] ?? "",
  );
  if (!t || !d) return undefined;
  return parseVnSourceTime(`${t} ${d}`);
}

function classifyAncaratUnit(unitText: string): Product | undefined {
  const n = normalizeName(unitText);
  if (/^1\s*luong$/.test(n)) return "silver_1l";
  if (/^5\s*luong$/.test(n)) return "silver_5l";
  if (/^10\s*luong$/.test(n)) return "silver_10l";
  if (/^(?:0[,.]5\s*kg|500\s*(?:g|gram))$/.test(n)) return "silver_500g";
  if (/^(?:1\s*kg|1000\s*(?:g|gram))$/.test(n)) return "silver_1kg";
  return undefined;
}

function pickCapsuleGroup(html: string): { name: string; body: string } | null {
  const groups = [
    ...html.matchAll(
      /<a\b[^>]*class=["'][^"']*\bgrp\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi,
    ),
  ];
  let fallback: { name: string; body: string } | null = null;
  for (const g of groups) {
    const body = g[1] ?? "";
    const ln = stripTags(
      body.match(
        /<span\b[^>]*class=["'][^"']*\bln\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
      )?.[1] ?? "",
    );
    const norm = normalizeName(ln);
    if (norm.includes("bac tich tru 999 ban capsule"))
      return { name: ln, body };
    if (
      !fallback &&
      norm.includes("bac tich tru 999") &&
      !EXCLUDE_GROUP_RE.test(norm)
    ) {
      fallback = { name: ln, body };
    }
  }
  return fallback;
}

/** Đọc bảng giá bạc tích trữ Ancarat (bản Capsule) từ HTML `https://giabac.ancarat.com/bac`. */
export function parseAncaratSilver(html: string): ParsedPrice[] {
  const sourceTime = extractAncaratSilverTime(html);
  const group = pickCapsuleGroup(html);
  if (!group) return [];

  const items: ParsedPrice[] = [];
  const rowRe =
    /<div\b[^>]*class=["'][^"']*\bu\b[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*<div\b[^>]*class=["'][^"']*\bsl\b[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*<div\b[^>]*class=["'][^"']*\bby\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
  for (const m of group.body.matchAll(rowRe)) {
    const unitText = stripTags(m[1] ?? "");
    const product = classifyAncaratUnit(unitText);
    if (!product) continue;
    const rawSell = parsePrice(stripTags(m[2] ?? ""));
    const rawBuy = parsePrice(stripTags(m[3] ?? ""));
    items.push({
      asset: "silver",
      provider: "ancarat",
      product,
      name: `${group.name} (${unitText})`,
      buy:
        rawBuy !== undefined ? silverPricePerLuong(rawBuy, product) : undefined,
      sell:
        rawSell !== undefined
          ? silverPricePerLuong(rawSell, product)
          : undefined,
      ...(sourceTime ? { sourceTime } : {}),
    });
  }
  return items;
}
