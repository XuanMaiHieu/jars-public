import {
  formatQtyMilli,
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentAsset,
  type InvestmentProduct,
  type InvestmentProvider,
  type InvestmentView,
  MILLI_PER_LUONG,
  valueAtPrice,
} from "@jars/core";

/** Logic thuần của Đầu tư bạc (`V2BacDauTu` / `V2BacGhi` / `V2DesktopBac`). qty_milli = phần nghìn chỉ. */

export type SilverProduct =
  | "silver_1l"
  | "silver_5l"
  | "silver_10l"
  | "silver_500g"
  | "silver_1kg";

export const SILVER_PRODUCTS: readonly SilverProduct[] = [
  "silver_1l",
  "silver_5l",
  "silver_10l",
  "silver_500g",
  "silver_1kg",
];

/** Thứ tự hãng bán bạc trên bảng giá và form. */
export const SILVER_PROVIDERS: readonly InvestmentProvider[] = [
  "phuquy",
  "btmc",
  "ancarat",
];

export interface SilverSpec {
  product: SilverProduct;
  shortLabel: string;
  kindLabel: string;
  sizeLabel: string;
  desktopRowLabel: string;
  /** qty_milli của 1 miếng/thỏi. */
  pieceMilli: number;
  pieceUnit: "miếng" | "thỏi";
  /** Quy cách > 1 lượng: nhập theo miếng/thỏi. */
  isPiece: boolean;
  icon: string;
}

export const SILVER_SPECS: Record<SilverProduct, SilverSpec> = {
  silver_1l: {
    product: "silver_1l",
    shortLabel: "1 lượng",
    kindLabel: "Miếng",
    sizeLabel: "1 lượng",
    desktopRowLabel: "Miếng 1 lượng",
    pieceMilli: 10_000,
    pieceUnit: "miếng",
    isPiece: false,
    icon: "crop_square",
  },
  silver_5l: {
    product: "silver_5l",
    shortLabel: "5 lượng",
    kindLabel: "Miếng",
    sizeLabel: "5 lượng",
    desktopRowLabel: "Miếng 5 lượng",
    pieceMilli: 50_000,
    pieceUnit: "miếng",
    isPiece: true,
    icon: "crop_square",
  },
  silver_10l: {
    product: "silver_10l",
    shortLabel: "10 lượng",
    kindLabel: "Thỏi",
    sizeLabel: "10 lượng",
    desktopRowLabel: "Thỏi 10 lượng",
    pieceMilli: 100_000,
    pieceUnit: "thỏi",
    isPiece: true,
    icon: "view_agenda",
  },
  silver_500g: {
    product: "silver_500g",
    shortLabel: "0,5 kg",
    kindLabel: "Thỏi",
    sizeLabel: "0,5 kg",
    desktopRowLabel: "Thỏi 0,5 kg",
    pieceMilli: 133_333,
    pieceUnit: "thỏi",
    isPiece: true,
    icon: "view_agenda",
  },
  silver_1kg: {
    product: "silver_1kg",
    shortLabel: "1 kg",
    kindLabel: "Thỏi",
    sizeLabel: "1 kg",
    desktopRowLabel: "Thỏi 1 kg",
    pieceMilli: 266_667,
    pieceUnit: "thỏi",
    isPiece: true,
    icon: "view_agenda",
  },
};

export function isSilverProduct(p: InvestmentProduct): p is SilverProduct {
  return (SILVER_PRODUCTS as readonly string[]).includes(p);
}

export function assetOfProduct(p: InvestmentProduct): InvestmentAsset {
  return isSilverProduct(p) ? "silver" : "gold";
}

/** Đơn vị báo giá: vàng theo chỉ, bạc theo lượng. */
export function priceUnitLabel(asset: InvestmentAsset): "chỉ" | "lượng" {
  return asset === "silver" ? "lượng" : "chỉ";
}

/** Tên ngắn của hãng trong ô hẹp. */
export function shortProviderLabel(provider: InvestmentProvider): string {
  return provider === "btmc"
    ? "Bảo Tín M.Châu"
    : INVESTMENT_PROVIDER_LABEL[provider];
}

/** Số miếng/thỏi → qty_milli (1 kg = 266.667, 0,5 kg = 133.333). */
export function piecesToQtyMilli(
  product: SilverProduct,
  pieces: number,
): number {
  return pieces * SILVER_SPECS[product].pieceMilli;
}

/** qty_milli đúng bằng số nguyên miếng/thỏi (quy cách > 1 lượng) → số đó; ngược lại null. */
export function exactPieceCount(
  product: SilverProduct,
  qtyMilli: number,
): number | null {
  const spec = SILVER_SPECS[product];
  if (
    !spec.isPiece ||
    !Number.isSafeInteger(qtyMilli) ||
    qtyMilli <= 0 ||
    qtyMilli % spec.pieceMilli !== 0
  ) {
    return null;
  }
  return qtyMilli / spec.pieceMilli;
}

/** Số lượng người gõ theo LƯỢNG (`"13,5"`, `"26,6667"`) → qty_milli; không dùng float. */
export function parseQtyLuongInput(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  const normalized = trimmed.startsWith(".") ? `0${trimmed}` : trimmed;
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) return null;
  const [wholeStr = "0", fracStr = ""] = normalized.split(".");
  const milli =
    Number(wholeStr) * MILLI_PER_LUONG + Number(fracStr.padEnd(4, "0"));
  if (!Number.isSafeInteger(milli) || milli <= 0) return null;
  return milli;
}

/** qty_milli → chuỗi điền ô nhập theo lượng (`135000` → `"13,5"`, 0 → `""`). */
export function formatQtyLuongInput(qtyMilli: number): string {
  if (!Number.isSafeInteger(qtyMilli) || qtyMilli <= 0) return "";
  return formatQtyMilli(qtyMilli, "silver").replace(" lượng", "");
}

/** Như `formatQtyLuongInput` nhưng 0 → `"0"`. */
export function formatLuongQty(qtyMilli: number): string {
  return qtyMilli <= 0 ? "0" : formatQtyLuongInput(qtyMilli);
}

/** `"1 thỏi"` khi đúng nguyên miếng/thỏi, ngược lại `"3,5 lượng"` / `"26,6667 lượng"`. */
export function formatSilverPieceOrLuong(
  product: SilverProduct,
  qtyMilli: number,
): string {
  if (qtyMilli <= 0) return "0 lượng";
  const count = exactPieceCount(product, qtyMilli);
  if (count !== null) return `${count} ${SILVER_SPECS[product].pieceUnit}`;
  return formatQtyMilli(qtyMilli, "silver");
}

/** Bước ± của stepper: 1 miếng/thỏi (quy cách 1 lượng: 1 lượng). Giữ phần lẻ. */
export function stepSilverQty(
  product: SilverProduct,
  qtyMilli: number,
  dir: 1 | -1,
  maxMilli?: number,
): number {
  const step = SILVER_SPECS[product].pieceMilli;
  const cur = Number.isSafeInteger(qtyMilli) && qtyMilli > 0 ? qtyMilli : 0;
  const next = dir === -1 ? (cur >= step ? cur - step : cur) : cur + step;
  if (maxMilli === undefined) return next;
  return Math.min(Math.max(0, maxMilli), next);
}

/** Quy cách 1 lượng: giữ phần nguyên lượng, đặt phần mười (0,1 lượng = 1.000 milli). */
export function setSilverLuongTenth(
  qtyMilli: number,
  tenth: number,
  maxMilli?: number,
): number {
  const cur = Number.isSafeInteger(qtyMilli) && qtyMilli > 0 ? qtyMilli : 0;
  if (!Number.isInteger(tenth) || tenth < 0 || tenth > 9) return cur;
  const target =
    Math.floor(cur / MILLI_PER_LUONG) * MILLI_PER_LUONG + tenth * 1_000;
  if (target <= 0) return cur;
  if (maxMilli !== undefined && target > Math.max(0, maxMilli)) return cur;
  return target;
}

export interface SilverQtyChip {
  key: string;
  label: string;
  qtyMilli: number;
  selected: boolean;
  disabled: boolean;
}

export interface SilverTenthChip {
  tenth: number;
  label: string;
  targetMilli: number;
  selected: boolean;
  disabled: boolean;
}

/** Chip chọn nhanh: > 1 lượng theo miếng/thỏi (mua 1/2/3/5, bán 1 · Tất cả); 1 lượng theo lượng. */
export function silverQuickChips(
  product: SilverProduct,
  mode: "mua" | "ban",
  qtyMilli: number | null,
  heldMilli: number,
): SilverQtyChip[] {
  const spec = SILVER_SPECS[product];
  const held = Math.max(0, heldMilli);
  const chip = (
    key: string,
    label: string,
    q: number,
    disabled: boolean,
  ): SilverQtyChip => ({
    key,
    label,
    qtyMilli: q,
    selected: !disabled && q > 0 && qtyMilli === q,
    disabled,
  });
  if (spec.isPiece) {
    if (mode === "mua") {
      return [1, 2, 3, 5].map((n) =>
        chip(String(n), `${n} ${spec.pieceUnit}`, n * spec.pieceMilli, false),
      );
    }
    return [
      chip("1", `1 ${spec.pieceUnit}`, spec.pieceMilli, held < spec.pieceMilli),
      chip("all", "Tất cả", held, held <= 0),
    ];
  }
  if (mode === "mua") {
    return [1, 2, 5, 10].map((n) =>
      chip(String(n), String(n), n * MILLI_PER_LUONG, false),
    );
  }
  return [
    chip("1", "1", MILLI_PER_LUONG, held < MILLI_PER_LUONG),
    chip("2", "2", 2 * MILLI_PER_LUONG, held < 2 * MILLI_PER_LUONG),
    chip(
      "all",
      held > 0 ? `Tất cả ${formatLuongQty(held)}` : "Tất cả",
      held,
      held <= 0,
    ),
  ];
}

/** Lưới phần lẻ 0,1–0,9 lượng của quy cách 1 lượng. */
export function silverTenthChips(
  qtyMilli: number | null,
  maxMilli?: number,
): SilverTenthChip[] {
  const cur = qtyMilli !== null && qtyMilli > 0 ? qtyMilli : 0;
  const whole = Math.floor(cur / MILLI_PER_LUONG);
  const frac = cur % MILLI_PER_LUONG;
  const activeTenth = cur > 0 && frac % 1_000 === 0 ? frac / 1_000 : -1;
  const cap = maxMilli !== undefined ? Math.max(0, maxMilli) : undefined;
  return Array.from({ length: 10 }, (_, tenth) => {
    const targetMilli = whole * MILLI_PER_LUONG + tenth * 1_000;
    const disabled =
      targetMilli === 0 || (cap !== undefined && targetMilli > cap);
    return {
      tenth,
      label: tenth === 0 ? "Chẵn" : `0,${tenth}`,
      targetMilli,
      selected: !disabled && activeTenth === tenth,
      disabled,
    };
  });
}

export function heldOf(
  positions: readonly Pick<
    InvestmentView,
    "provider" | "product" | "heldMilli"
  >[],
  provider: InvestmentProvider,
  product: InvestmentProduct,
): number {
  return (
    positions.find((p) => p.provider === provider && p.product === product)
      ?.heldMilli ?? 0
  );
}

/** Giá ước tính của 1 miếng/thỏi theo giá/lượng (half up). */
export function silverPieceApproxVnd(
  product: SilverProduct,
  pricePerLuong: number,
): number {
  return valueAtPrice(
    SILVER_SPECS[product].pieceMilli,
    pricePerLuong,
    "silver",
  );
}

/** Số lượng mặc định khi chọn quy cách hoặc đổi chiều mua/bán. */
export function defaultSilverQtyMilli(
  product: SilverProduct,
  mode: "mua" | "ban",
  heldMilli: number,
): number {
  const piece = SILVER_SPECS[product].pieceMilli;
  if (mode === "ban" && heldMilli > 0) {
    return Math.min(heldMilli, piece);
  }
  return piece;
}

/** Dòng "Đang giữ …" ở header ô Số lượng khi bán bạc. */
export function formatSilverHeldNote(
  product: SilverProduct,
  heldMilli: number,
): string {
  if (heldMilli <= 0) return "";
  const count = exactPieceCount(product, heldMilli);
  if (count !== null) {
    return `Đang giữ ${count} ${SILVER_SPECS[product].pieceUnit} · ${formatQtyMilli(heldMilli, "silver")}`;
  }
  return `Đang giữ ${formatQtyMilli(heldMilli, "silver")}`;
}
