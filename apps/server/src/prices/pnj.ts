import { classifyProduct, parseVnSourceTime } from "./parse-utils";
import type { ParsedPrice } from "./types";

export function parsePnj(input: string): ParsedPrice[] {
  const data: unknown = JSON.parse(input);
  if (
    typeof data !== "object" ||
    data === null ||
    !("data" in data) ||
    !Array.isArray(data.data)
  )
    throw new Error("PNJ thiếu danh sách giá");
  const updateDate =
    "updateDate" in data && typeof data.updateDate === "string"
      ? data.updateDate
      : "";
  const sourceTime = parseVnSourceTime(updateDate);
  const prices: ParsedPrice[] = [];
  for (const row of data.data) {
    if (typeof row !== "object" || row === null) continue;
    const name =
      "tensp" in row && typeof row.tensp === "string"
        ? row.tensp
        : "masp" in row && typeof row.masp === "string"
          ? row.masp
          : "";
    const product = classifyProduct(name);
    if (!product) continue;
    const buy =
      "giamua" in row &&
      typeof row.giamua === "number" &&
      Number.isSafeInteger(row.giamua * 1000)
        ? row.giamua * 1000
        : undefined;
    const sell =
      "giaban" in row &&
      typeof row.giaban === "number" &&
      Number.isSafeInteger(row.giaban * 1000)
        ? row.giaban * 1000
        : undefined;
    prices.push({
      product,
      asset: "gold",
      name,
      buy,
      sell,
      ...(sourceTime ? { sourceTime } : {}),
    });
  }
  return prices;
}
