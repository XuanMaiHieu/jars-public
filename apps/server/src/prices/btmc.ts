import { classifyProduct, parsePrice, parseVnSourceTime } from "./parse-utils";
import { silverPricePerLuong } from "./silver-unit";
import type { ParsedPrice, Product, Provider } from "./types";

function silver(
  name: string,
): { provider: Provider; product: Product } | undefined {
  const n = name.toUpperCase();
  const provider = n.includes("(PHÚ QUÝ)")
    ? "phuquy"
    : n.includes("(BẠC RỒNG THĂNG LONG AG 999)")
      ? "btmc"
      : n.includes("(ANCARAT)")
        ? "ancarat"
        : undefined;
  if (
    !provider ||
    !n.includes("BẠC") ||
    /MỸ\s*NGHỆ|TRANG\s*SỨC|NHẪN|LẮC|VÒNG|QUÀ/.test(n)
  )
    return undefined;
  // The left boundary prevents "11 LƯỢNG" and "15 LƯỢNG" from being
  // mistaken for the 1- and 5-lượng bars respectively.
  const product = /(?<![\d,.])1\s*KG|(?<![\d,.])1000\s*GRAM/.test(n)
    ? "silver_1kg"
    : /(?<![\d,.])0[,.]5\s*KG|(?<![\d,.])500\s*GRAM/.test(n)
      ? "silver_500g"
      : /(?<![\d,.])10\s*LƯỢNG/.test(n)
        ? "silver_10l"
        : /(?<![\d,.])5\s*LƯỢNG/.test(n)
          ? "silver_5l"
          : /(?<![\d,.])1\s*LƯỢNG/.test(n)
            ? "silver_1l"
            : undefined;
  return product ? { provider, product } : undefined;
}

export function parseBtmc(input: string): ParsedPrice[] {
  const data: unknown = JSON.parse(input);
  if (
    typeof data !== "object" ||
    data === null ||
    !("DataList" in data) ||
    typeof data.DataList !== "object" ||
    data.DataList === null ||
    !("Data" in data.DataList) ||
    !Array.isArray(data.DataList.Data)
  )
    throw new Error("BTMC thiếu danh sách giá");
  const newest = new Map<string, ParsedPrice & { timestamp: number }>();
  for (const value of data.DataList.Data) {
    if (typeof value !== "object" || value === null || !("@row" in value))
      continue;
    const index = String(value["@row"]);
    const name =
      typeof value[`@n_${index}`] === "string"
        ? (value[`@n_${index}`] as string)
        : "";
    // Bạc nhẫn có thể chứa "nhẫn tròn"; không được để classifier vàng nhận
    // nhầm bất cứ dòng nào có chữ BẠC.
    const product = name.toUpperCase().includes("BẠC")
      ? undefined
      : classifyProduct(name);
    const silverInfo = silver(name);
    const dateText =
      typeof value[`@d_${index}`] === "string"
        ? (value[`@d_${index}`] as string)
        : "";
    const sourceTime = parseVnSourceTime(dateText);
    if ((!product && !silverInfo) || !sourceTime) continue;
    const rawBuy =
      typeof value[`@pb_${index}`] === "string"
        ? parsePrice(value[`@pb_${index}`] as string)
        : undefined;
    const rawSell =
      typeof value[`@ps_${index}`] === "string"
        ? parsePrice(value[`@ps_${index}`] as string)
        : undefined;
    const resolvedProduct = silverInfo?.product ?? product;
    if (!resolvedProduct) continue;
    const price: ParsedPrice & { timestamp: number } = {
      product: resolvedProduct,
      asset: silverInfo ? "silver" : "gold",
      ...(silverInfo ? { provider: silverInfo.provider } : {}),
      name,
      buy:
        rawBuy === undefined || !silverInfo
          ? rawBuy
          : silverPricePerLuong(rawBuy, silverInfo.product),
      sell:
        rawSell === undefined || !silverInfo
          ? rawSell
          : silverPricePerLuong(rawSell, silverInfo.product),
      sourceTime,
      timestamp: Date.parse(sourceTime),
    };
    const previous = newest.get(name);
    if (!previous || previous.timestamp < price.timestamp)
      newest.set(name, price);
  }
  return [...newest.values()].map(({ timestamp: _timestamp, ...item }) => item);
}
