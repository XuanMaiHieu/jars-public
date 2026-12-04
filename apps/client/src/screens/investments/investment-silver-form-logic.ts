import {
  formatVnd,
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentEntry,
  type InvestmentProvider,
  type InvestmentView,
  toVnIso,
} from "@jars/core";
import type { PriceResult } from "../../data/price-api";
import {
  formatQuoteTimestamp,
  pickQuoteForPosition,
  type ResolvedQuote,
} from "./investment-price-logic";
import {
  formatSilverPieceOrLuong,
  heldOf,
  isSilverProduct,
  SILVER_PROVIDERS,
  SILVER_SPECS,
  type SilverProduct,
  shortProviderLabel,
  silverPieceApproxVnd,
} from "./investment-silver-logic";

/** Có ít nhất một giá bạc nào (từ API hoặc từ vị thế) — nếu không, cho chọn mọi hãng và nhập tay. */
export function anySilverQuoteAvailable(
  quotes: readonly PriceResult[],
  positions: readonly InvestmentView[],
): boolean {
  return (
    quotes.some((q) => isSilverProduct(q.product) && q.quote !== undefined) ||
    positions.some((p) => p.asset === "silver" && p.price !== null)
  );
}

/** Hãng bán quy cách này (có giá) hoặc đang giữ vị thế đó. */
export function providerSupportsSilverSpec(
  provider: InvestmentProvider,
  product: SilverProduct,
  quotes: readonly PriceResult[],
  positions: readonly InvestmentView[],
): boolean {
  if (!SILVER_PROVIDERS.includes(provider)) return false;
  if (!anySilverQuoteAvailable(quotes, positions)) return true;
  return (
    pickQuoteForPosition(quotes, positions, provider, product) !== null ||
    heldOf(positions, provider, product) > 0
  );
}

/** Đổi quy cách mà hãng hiện tại không có → tự nhảy sang hãng có (bán: hãng đang giữ). */
export function resolveSilverProviderForSpec(opts: {
  currentProvider: InvestmentProvider;
  nextSpec: SilverProduct;
  mode: "mua" | "ban";
  quotes: readonly PriceResult[];
  positions: readonly InvestmentView[];
}): InvestmentProvider {
  const { currentProvider, nextSpec, mode, quotes, positions } = opts;
  if (mode === "ban") {
    if (heldOf(positions, currentProvider, nextSpec) > 0) {
      return currentProvider;
    }
    const holder = SILVER_PROVIDERS.find(
      (p) => heldOf(positions, p, nextSpec) > 0,
    );
    if (holder !== undefined) return holder;
  }
  if (
    providerSupportsSilverSpec(currentProvider, nextSpec, quotes, positions)
  ) {
    return currentProvider;
  }
  return (
    SILVER_PROVIDERS.find((p) =>
      providerSupportsSilverSpec(p, nextSpec, quotes, positions),
    ) ?? "phuquy"
  );
}

export interface SilverShopOption {
  provider: InvestmentProvider;
  shortName: string;
  fullName: string;
  note: string;
  desktopNote: string;
  selected: boolean;
  disabled: boolean;
}

/** 3 thẻ hãng của form bạc: bán ra/lượng (mua), giữ n thỏi/chưa giữ (bán), mờ khi hãng không bán. */
export function buildSilverShopOptions(opts: {
  mode: "mua" | "ban";
  product: SilverProduct;
  selected: InvestmentProvider;
  isEdit: boolean;
  quotes: readonly PriceResult[];
  positions: readonly InvestmentView[];
}): SilverShopOption[] {
  const { mode, product, isEdit, quotes, positions } = opts;
  return SILVER_PROVIDERS.map((provider) => {
    const selected = provider === opts.selected;
    const held = heldOf(positions, provider, product);
    const supported =
      (isEdit && selected) ||
      providerSupportsSilverSpec(provider, product, quotes, positions);
    const quote = pickQuoteForPosition(quotes, positions, provider, product);
    const hm = quote ? formatQuoteTimestamp(quote).slice(0, 5) : "";
    let note: string;
    let desktopNote: string;
    if (!supported) {
      note = "Không bán loại này";
      desktopNote = note;
    } else if (mode === "ban") {
      note =
        held > 0
          ? `giữ ${formatSilverPieceOrLuong(product, held)}`
          : "chưa giữ";
      desktopNote = quote
        ? `mua vào ${formatVnd(quote.buy, { symbol: false })}${hm ? ` · ${hm}` : ""}`
        : note;
    } else {
      note = quote
        ? `bán ra ${formatVnd(quote.sell, { symbol: false })}`
        : "Chưa có giá";
      desktopNote = quote && hm ? `${note} · ${hm}` : note;
    }
    return {
      provider,
      shortName: shortProviderLabel(provider),
      fullName: INVESTMENT_PROVIDER_LABEL[provider],
      note,
      desktopNote,
      selected,
      disabled:
        !supported ||
        (isEdit && !selected) ||
        (!isEdit && mode === "ban" && held <= 0),
    };
  });
}

/** Dòng gợi ý dưới ô Giá / lượng, kèm `≈ X ₫/thỏi` cho quy cách > 1 lượng. */
export function buildSilverPriceHint(opts: {
  mode: "mua" | "ban";
  provider: InvestmentProvider;
  product: SilverProduct;
  quote: ResolvedQuote | null;
  currentPricePerLuong: number | null;
  editingEntry?: Pick<InvestmentEntry, "kind" | "occurredAt"> | null;
}): string {
  const { mode, provider, product, quote, editingEntry } = opts;
  const spec = SILVER_SPECS[product];
  const approx =
    spec.isPiece &&
    opts.currentPricePerLuong !== null &&
    opts.currentPricePerLuong > 0
      ? ` · ≈ ${formatVnd(silverPieceApproxVnd(product, opts.currentPricePerLuong), { symbol: false })} ₫/${spec.pieceUnit}`
      : "";
  if (editingEntry) {
    const iso = toVnIso(editingEntry.occurredAt);
    const verb = editingEntry.kind === "sell" ? "bán" : "mua";
    return `Giá lúc ${verb} ${iso.slice(8, 10)}/${iso.slice(5, 7)} (giữ nguyên khi sửa, sửa tay được)${approx}.`;
  }
  const label = INVESTMENT_PROVIDER_LABEL[provider];
  if (!quote) {
    return `Chưa có giá ${label}. Nhập giá/lượng theo hoá đơn${approx}.`;
  }
  const stamp = formatQuoteTimestamp(quote);
  const at = stamp ? ` lúc ${quote.stale ? stamp : stamp.slice(0, 5)}` : "";
  const prefix = mode === "ban" ? "Giá mua vào" : "Giá bán ra";
  const suffix =
    mode === "ban" ? "(giá hãng trả khi bạn bán)" : "(giá bạn trả khi mua)";
  return `${prefix} ${label}${at}${quote.stale ? " · giá cũ" : ""} ${suffix}${approx}.`;
}

/** Nhãn nút lưu: "Lưu mua 1 thỏi" / "Lưu bán 3,5 lượng" / "Lưu thay đổi". */
export function buildSilverFormCta(opts: {
  isEdit: boolean;
  mode: "mua" | "ban";
  product: SilverProduct;
  qtyMilli: number | null;
  availableHeldMilli: number;
}): { label: string; qtyValid: boolean } {
  const { qtyMilli } = opts;
  const qtyValid =
    qtyMilli !== null &&
    qtyMilli > 0 &&
    (opts.mode !== "ban" ||
      (opts.availableHeldMilli > 0 && qtyMilli <= opts.availableHeldMilli));
  if (!qtyValid || qtyMilli === null) {
    const noHeld =
      !opts.isEdit && opts.mode === "ban" && opts.availableHeldMilli <= 0;
    return {
      label: noHeld ? "Chưa giữ loại này" : "Chọn số lượng",
      qtyValid: false,
    };
  }
  if (opts.isEdit) return { label: "Lưu thay đổi", qtyValid: true };
  const qty = formatSilverPieceOrLuong(opts.product, qtyMilli);
  return {
    label: opts.mode === "ban" ? `Lưu bán ${qty}` : `Lưu mua ${qty}`,
    qtyValid: true,
  };
}
