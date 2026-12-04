import type {
  InvestmentAsset,
  InvestmentEntry,
  InvestmentProduct,
  InvestmentProvider,
  InvestmentView,
} from "@jars/core";
import { type MutableRefObject, useEffect, useMemo } from "react";
import type { PriceResult } from "../../data/price-api";
import {
  buildFormCta,
  buildPriceHint,
  buildSilverFormCta,
  buildSilverPriceHint,
  buildSilverShopOptions,
  defaultSilverQtyMilli,
  formatQtyChiInput,
  formatQtyLuongInput,
  heldOf,
  isSilverProduct,
  normalizeQtyChiInput,
  PROVIDERS,
  type pickQuoteForPosition,
  providerSupportsSilverSpec,
  resolveSilverProviderForSpec,
  type SilverProduct,
  setSilverLuongTenth,
  setTenth,
  silverQuickChips,
  silverTenthChips,
  stepSilverQty,
  stepWholeChi,
  tenthChips,
  wholeChips,
} from "./investments-logic";

const ALL_PRODUCTS: readonly InvestmentProduct[] = [
  "ring",
  "sjc",
  "silver_1l",
  "silver_5l",
  "silver_10l",
  "silver_500g",
  "silver_1kg",
];
const ALL_PROVIDERS: readonly InvestmentProvider[] = [
  "phuquy",
  "pnj",
  "btmc",
  "ancarat",
];

export function parseParamProduct(
  raw: string | undefined,
): InvestmentProduct | undefined {
  return ALL_PRODUCTS.includes(raw as InvestmentProduct)
    ? (raw as InvestmentProduct)
    : undefined;
}

export function parseParamProvider(
  raw: string | undefined,
): InvestmentProvider | undefined {
  return ALL_PROVIDERS.includes(raw as InvestmentProvider)
    ? (raw as InvestmentProvider)
    : undefined;
}

export function parseParamAsset(
  raw: string | undefined,
): InvestmentAsset | undefined {
  return raw === "gold" || raw === "silver" ? raw : undefined;
}

export function resolveSilverSeedTarget({
  product,
  provider,
  paramProvider,
  mode,
  quotes,
  positions,
}: {
  product: SilverProduct;
  provider: InvestmentProvider;
  paramProvider: InvestmentProvider | undefined;
  mode: "mua" | "ban";
  quotes: PriceResult[];
  positions: readonly InvestmentView[];
}): { provider: InvestmentProvider; qtyText: string } {
  const explicitOk =
    paramProvider !== undefined &&
    providerSupportsSilverSpec(paramProvider, product, quotes, positions);
  const nextProv = explicitOk
    ? provider
    : resolveSilverProviderForSpec({
        currentProvider: provider,
        nextSpec: product,
        mode,
        quotes,
        positions,
      });
  return {
    provider: nextProv,
    qtyText: formatQtyLuongInput(
      defaultSilverQtyMilli(
        product,
        mode,
        heldOf(positions, nextProv, product),
      ),
    ),
  };
}

export interface UseSilverFormHandlersParams {
  isEdit: boolean;
  mode: "mua" | "ban";
  asset: InvestmentAsset;
  product: InvestmentProduct;
  provider: InvestmentProvider;
  qtyMilli: number | null;
  pricePerChi: number | null;
  availableHeldMilli: number;
  maxSellMilli: number | undefined;
  resolvedQuote: ReturnType<typeof pickQuoteForPosition>;
  editingEntry: InvestmentEntry | undefined;
  quotes: PriceResult[];
  positions: readonly InvestmentView[];
  userPickedTargetRef: MutableRefObject<boolean>;
  createdPositionIdRef: MutableRefObject<string | null>;
  setMode: (m: "mua" | "ban") => void;
  setProduct: (p: InvestmentProduct) => void;
  setProvider: (p: InvestmentProvider) => void;
  setQtyText: (v: string) => void;
  setEditingLuong: (v: boolean) => void;
  setPriceText: (v: string) => void;
  setPriceEdited: (v: boolean) => void;
  setTotalText: (v: string) => void;
  setTotalEdited: (v: boolean) => void;
  setSaveError: (v: string | null) => void;
  setShopSheetOpen: (v: boolean) => void;
}

/** Tách các lựa chọn và handler bạc / số lượng khỏi `useInvestmentForm`. */
export function useSilverFormHandlers({
  isEdit,
  mode,
  asset,
  product,
  provider,
  qtyMilli,
  pricePerChi,
  availableHeldMilli,
  maxSellMilli,
  resolvedQuote,
  editingEntry,
  quotes,
  positions,
  userPickedTargetRef,
  createdPositionIdRef,
  setMode,
  setProduct,
  setProvider,
  setQtyText,
  setEditingLuong,
  setPriceText,
  setPriceEdited,
  setTotalText,
  setTotalEdited,
  setSaveError,
  setShopSheetOpen,
}: UseSilverFormHandlersParams) {
  useEffect(() => {
    if (isEdit || userPickedTargetRef.current || !isSilverProduct(product)) {
      return;
    }
    if (!providerSupportsSilverSpec(provider, product, quotes, positions)) {
      setProvider(
        resolveSilverProviderForSpec({
          currentProvider: provider,
          nextSpec: product,
          mode,
          quotes,
          positions,
        }),
      );
    }
  }, [
    isEdit,
    product,
    provider,
    mode,
    quotes,
    positions,
    userPickedTargetRef,
    setProvider,
  ]);

  const silverShops = useMemo(
    () =>
      isSilverProduct(product)
        ? buildSilverShopOptions({
            mode,
            product,
            selected: provider,
            isEdit,
            quotes,
            positions,
          })
        : [],
    [product, mode, provider, isEdit, quotes, positions],
  );

  const quickChips = isSilverProduct(product)
    ? silverQuickChips(product, mode, qtyMilli, availableHeldMilli)
    : wholeChips(mode, qtyMilli, availableHeldMilli);

  const tenthOptions = isSilverProduct(product)
    ? silverTenthChips(qtyMilli, maxSellMilli)
    : tenthChips(qtyMilli, maxSellMilli);

  const priceHint = isSilverProduct(product)
    ? buildSilverPriceHint({
        mode,
        provider,
        product,
        quote: resolvedQuote,
        currentPricePerLuong: pricePerChi,
        editingEntry: editingEntry ?? null,
      })
    : buildPriceHint(mode, provider, resolvedQuote, editingEntry);

  const cta = isSilverProduct(product)
    ? buildSilverFormCta({
        isEdit,
        mode,
        product,
        qtyMilli,
        availableHeldMilli,
      })
    : buildFormCta({
        isEdit,
        mode,
        qtyMilli,
        availableHeldMilli,
      });

  const handleModeSelect = (m: "mua" | "ban") => {
    setMode(m);
    setEditingLuong(false);
    setPriceEdited(false);
    setTotalEdited(false);
    setSaveError(null);
    if (isSilverProduct(product)) {
      const nextProv = resolveSilverProviderForSpec({
        currentProvider: provider,
        nextSpec: product,
        mode: m,
        quotes,
        positions,
      });
      setProvider(nextProv);
      const held = heldOf(positions, nextProv, product);
      setQtyText(formatQtyLuongInput(defaultSilverQtyMilli(product, m, held)));
    }
  };

  const handleAssetSelect = (nextAsset: InvestmentAsset) => {
    if (nextAsset === asset) return;
    userPickedTargetRef.current = true;
    setEditingLuong(false);
    setPriceEdited(false);
    setTotalEdited(false);
    setSaveError(null);
    createdPositionIdRef.current = null;
    if (nextAsset === "gold") {
      setProduct("ring");
      setProvider(PROVIDERS.includes(provider) ? provider : "phuquy");
      setQtyText("1");
      return;
    }
    const heldSilver =
      mode === "ban"
        ? positions.find((p) => isSilverProduct(p.product) && p.heldMilli > 0)
        : undefined;
    const nextSpec =
      heldSilver && isSilverProduct(heldSilver.product)
        ? heldSilver.product
        : "silver_1kg";
    const nextProv = resolveSilverProviderForSpec({
      currentProvider: heldSilver?.provider ?? provider,
      nextSpec,
      mode,
      quotes,
      positions,
    });
    setProduct(nextSpec);
    setProvider(nextProv);
    setQtyText(
      formatQtyLuongInput(
        defaultSilverQtyMilli(
          nextSpec,
          mode,
          heldOf(positions, nextProv, nextSpec),
        ),
      ),
    );
  };

  const handleProductSelect = (p: InvestmentProduct) => {
    userPickedTargetRef.current = true;
    setProduct(p);
    setEditingLuong(false);
    setPriceEdited(false);
    setTotalEdited(false);
    createdPositionIdRef.current = null;
    if (isSilverProduct(p)) {
      const nextProv = resolveSilverProviderForSpec({
        currentProvider: provider,
        nextSpec: p,
        mode,
        quotes,
        positions,
      });
      setProvider(nextProv);
      setQtyText(
        formatQtyLuongInput(
          defaultSilverQtyMilli(p, mode, heldOf(positions, nextProv, p)),
        ),
      );
    }
  };

  const handleProviderSelect = (prov: InvestmentProvider) => {
    userPickedTargetRef.current = true;
    setProvider(prov);
    setPriceEdited(false);
    setTotalEdited(false);
    createdPositionIdRef.current = null;
    setShopSheetOpen(false);
    if (isSilverProduct(product) && mode === "ban") {
      const held = heldOf(positions, prov, product);
      setQtyText(
        formatQtyLuongInput(defaultSilverQtyMilli(product, mode, held)),
      );
    }
  };

  const handleQtyChange = (raw: string) => {
    setQtyText(normalizeQtyChiInput(raw));
    setTotalEdited(false);
    setSaveError(null);
  };

  const handleStep = (delta: 1 | -1) => {
    const base = qtyMilli ?? 0;
    if (isSilverProduct(product)) {
      const next = stepSilverQty(product, base, delta, maxSellMilli);
      setQtyText(next === 0 ? "0" : formatQtyLuongInput(next));
      setEditingLuong(false);
    } else {
      const next = stepWholeChi(base, delta, maxSellMilli);
      setQtyText(next === 0 ? "0" : formatQtyChiInput(next));
    }
    setTotalEdited(false);
    setSaveError(null);
  };

  const handleChipSelect = (chipQtyMilli: number) => {
    if (asset === "silver") {
      setQtyText(chipQtyMilli <= 0 ? "0" : formatQtyLuongInput(chipQtyMilli));
      setEditingLuong(false);
    } else {
      setQtyText(chipQtyMilli <= 0 ? "0" : formatQtyChiInput(chipQtyMilli));
    }
    setTotalEdited(false);
    setSaveError(null);
  };

  const handleTenthSelect = (tenth: number) => {
    const base = qtyMilli ?? 0;
    const next =
      asset === "silver"
        ? setSilverLuongTenth(base, tenth, maxSellMilli)
        : setTenth(base, tenth, maxSellMilli);
    if (next !== base && next > 0) {
      setQtyText(
        asset === "silver"
          ? formatQtyLuongInput(next)
          : formatQtyChiInput(next),
      );
      setTotalEdited(false);
      setSaveError(null);
    }
  };

  const handlePriceChange = (formatted: string) => {
    setPriceEdited(true);
    setTotalEdited(false);
    setPriceText(formatted);
  };

  const handleTotalChange = (formatted: string) => {
    setTotalEdited(true);
    setTotalText(formatted);
  };

  return {
    silverShops,
    quickChips,
    tenthOptions,
    priceHint,
    cta,
    handleModeSelect,
    handleAssetSelect,
    handleProductSelect,
    handleProviderSelect,
    handleQtyChange,
    handleStep,
    handleChipSelect,
    handleTenthSelect,
    handlePriceChange,
    handleTotalChange,
  };
}
