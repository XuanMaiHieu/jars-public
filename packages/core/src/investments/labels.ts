import type {
  InvestmentEntryKind,
  InvestmentProduct,
  InvestmentProvider,
} from "@jars/db";

/** Vietnamese product names (PRD-06 §2). */
export const INVESTMENT_PRODUCT_LABEL: Record<InvestmentProduct, string> = {
  ring: "Nhẫn tròn 999.9",
  sjc: "SJC miếng",
  silver_1l: "Bạc miếng 1 lượng",
  silver_5l: "Bạc miếng 5 lượng",
  silver_10l: "Bạc thỏi 10 lượng",
  silver_500g: "Bạc thỏi 0,5 kg",
  silver_1kg: "Bạc thỏi 1 kg",
};

/** Vietnamese shop names (PRD-06 §5). */
export const INVESTMENT_PROVIDER_LABEL: Record<InvestmentProvider, string> = {
  phuquy: "Phú Quý",
  pnj: "PNJ",
  btmc: "Bảo Tín Minh Châu",
  ancarat: "Ancarat",
};

export const INVESTMENT_ENTRY_KIND_LABEL: Record<InvestmentEntryKind, string> =
  {
    buy: "Mua",
    sell: "Bán",
  };

/** Default position name: "Nhẫn tròn 999.9 · Phú Quý". */
export function defaultInvestmentName(
  product: InvestmentProduct,
  provider: InvestmentProvider,
): string {
  return `${INVESTMENT_PRODUCT_LABEL[product]} · ${INVESTMENT_PROVIDER_LABEL[provider]}`;
}
