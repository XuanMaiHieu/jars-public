import {
  formatQtyMilli,
  type InvestmentAsset,
  type InvestmentProduct,
  type InvestmentProvider,
  mulDivRound,
  nowIso,
  priceUnitMilli,
  toVnIso,
} from "@jars/core";
import { useToast } from "@jars/ui/components";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { userMessage } from "../../data/errors";
import {
  useAddInvestmentEntry,
  useCreateInvestment,
  useDeleteInvestmentEntry,
  useInvestment,
  useInvestmentOverview,
  useInvestmentPrices,
  useRestoreInvestmentEntry,
  useUpdateInvestmentEntry,
} from "../../data/investment-queries";
import { useJars } from "../../data/queries";
import { partitionOverviewJars } from "../jars/jars-logic";
import type { FieldAnchor } from "../transaction-form/calendar-logic";
import type { PickerKind, ViewRef } from "../transaction-form/date-time-fields";
import { buildTradeSummary } from "./investment-trade-summary";
import {
  assetOfProduct,
  basePositionForForm,
  computeEntryTotal,
  computeGrowthImpact,
  formatInvestmentActionError,
  formatQtyChiInput,
  formatQtyLuongInput,
  formatSilverPieceOrLuong,
  formatVndDigitsInput,
  isSilverProduct,
  parsePositiveVndInput,
  parseQtyChiInput,
  parseQtyLuongInput,
  pickQuoteForPosition,
  prefillPricePerChi,
  previewRealizedPnl,
  resolveFormTargetSeed,
  SILVER_SPECS,
  shouldAutoComputeEntryTotal,
  validateInvestmentForm,
} from "./investments-logic";
import {
  parseParamAsset,
  parseParamProduct,
  parseParamProvider,
  resolveSilverSeedTarget,
  useSilverFormHandlers,
} from "./use-silver-form-handlers";

/** State, query, validation và submit cho màn Ghi / Sửa Mua / Bán vàng. */
export function useInvestmentForm() {
  const params = useLocalSearchParams<{
    mode?: string;
    investmentId?: string;
    entryId?: string;
    product?: string;
    provider?: string;
    asset?: string;
  }>();
  const router = useRouter();
  const { showToast } = useToast();

  const isEdit = Boolean(params.entryId && params.investmentId);
  const paramProduct = parseParamProduct(params.product);
  const paramProvider = parseParamProvider(params.provider);
  const paramAsset = parseParamAsset(params.asset);

  const overviewQuery = useInvestmentOverview();
  const pricesQuery = useInvestmentPrices();
  const jarsQuery = useJars();
  const detailQuery = useInvestment(params.investmentId ?? "", {
    enabled: Boolean(params.investmentId),
  });

  const createInvestment = useCreateInvestment();
  const addEntry = useAddInvestmentEntry();
  const updateEntry = useUpdateInvestmentEntry();
  const deleteEntry = useDeleteInvestmentEntry();
  const restoreEntry = useRestoreInvestmentEntry();

  const positions = overviewQuery.data?.positions ?? [];
  const quotes = pricesQuery.data?.quotes ?? [];
  const savingJar = useMemo(
    () => partitionOverviewJars(jarsQuery.data?.jars ?? []).savingJar,
    [jarsQuery.data?.jars],
  );

  const editingEntry = useMemo(
    () =>
      isEdit
        ? detailQuery.data?.entries.find((e) => e.id === params.entryId)
        : undefined,
    [isEdit, detailQuery.data?.entries, params.entryId],
  );

  const initialMode: "mua" | "ban" = params.mode === "ban" ? "ban" : "mua";
  const initialSeed = resolveFormTargetSeed({
    mode: initialMode,
    investmentId: params.investmentId,
    paramProduct,
    paramProvider,
    paramAsset,
    isEdit,
    userPicked: false,
    alreadySeededById: false,
    alreadySeededByParams: false,
    alreadySeededSellDefault: false,
    positionsLoaded: overviewQuery.data !== undefined,
    detailPosition: detailQuery.data ?? null,
    positions,
  });

  const initialProduct: InvestmentProduct = initialSeed.seed?.product ?? "ring";
  const [nowVn] = useState(() => toVnIso(nowIso()));
  const [mode, setMode] = useState<"mua" | "ban">(initialMode);
  const [product, setProduct] = useState<InvestmentProduct>(initialProduct);
  const [provider, setProvider] = useState<InvestmentProvider>(
    initialSeed.seed?.provider ?? "phuquy",
  );
  const [seededById, setSeededById] = useState(initialSeed.markSeededById);
  const [seededEditId, setSeededEditId] = useState<string | null>(null);
  const [qtyText, setQtyText] = useState(() =>
    isSilverProduct(initialProduct)
      ? formatQtyLuongInput(SILVER_SPECS[initialProduct].pieceMilli)
      : "1",
  );
  const [editingLuong, setEditingLuong] = useState(false);
  const [priceText, setPriceText] = useState("");
  const [totalText, setTotalText] = useState("");
  const [totalEdited, setTotalEdited] = useState(false);
  const [priceEdited, setPriceEdited] = useState(false);
  const [occurredAt, setOccurredAt] = useState(nowVn);
  const [note, setNote] = useState("");
  const [shopSheetOpen, setShopSheetOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<{
    kind: PickerKind;
    anchor: FieldAnchor;
  } | null>(null);
  const [rootHeight, setRootHeight] = useState(0);
  const rootRef = useRef<ViewRef>(null);
  const createdPositionIdRef = useRef<string | null>(null);
  const seededEditIdRef = useRef<string | null>(null);
  const seededByIdRef = useRef(initialSeed.markSeededById);
  const seededByParamsRef = useRef(initialSeed.markSeededByParams);
  const seededSellDefaultRef = useRef(initialSeed.markSeededSellDefault);
  const userPickedTargetRef = useRef(false);
  const justSeededEditRef = useRef(false);

  // Seed 1 lần khi mở với investmentId, params từ bảng giá hoặc mode=ban mặc định vị thế đang giữ.
  useEffect(() => {
    const res = resolveFormTargetSeed({
      mode,
      investmentId: params.investmentId,
      paramProduct,
      paramProvider,
      paramAsset,
      isEdit,
      userPicked: userPickedTargetRef.current,
      alreadySeededById: seededByIdRef.current,
      alreadySeededByParams: seededByParamsRef.current,
      alreadySeededSellDefault: seededSellDefaultRef.current,
      positionsLoaded: overviewQuery.data !== undefined,
      detailPosition: detailQuery.data ?? null,
      positions,
    });
    if (res.markSeededById) {
      seededByIdRef.current = true;
      setSeededById(true);
    }
    if (res.markSeededByParams) {
      seededByParamsRef.current = true;
    }
    if (res.markSeededSellDefault) {
      seededSellDefaultRef.current = true;
    }
    if (res.seed) {
      let nextProv = res.seed.provider;
      if (isSilverProduct(res.seed.product)) {
        const silverSeed = resolveSilverSeedTarget({
          product: res.seed.product,
          provider: nextProv,
          paramProvider,
          mode,
          quotes,
          positions,
        });
        nextProv = silverSeed.provider;
        setQtyText(silverSeed.qtyText);
        setEditingLuong(false);
      }
      setProduct(res.seed.product);
      setProvider(nextProv);
    }
  }, [
    mode,
    params.investmentId,
    paramProduct,
    paramProvider,
    paramAsset,
    isEdit,
    overviewQuery.data,
    detailQuery.data,
    positions,
    quotes,
  ]);

  useEffect(() => {
    if (!editingEntry || !detailQuery.data) return;
    if (seededEditIdRef.current === editingEntry.id) return;
    seededEditIdRef.current = editingEntry.id;
    setSeededEditId(editingEntry.id);
    setMode(editingEntry.kind === "sell" ? "ban" : "mua");
    setProduct(detailQuery.data.product);
    setProvider(detailQuery.data.provider);
    setQtyText(
      detailQuery.data.asset === "silver"
        ? formatQtyLuongInput(editingEntry.qtyMilli)
        : formatQtyChiInput(editingEntry.qtyMilli),
    );
    setEditingLuong(false);
    const unit = mulDivRound(
      editingEntry.amount,
      priceUnitMilli(detailQuery.data.asset),
      Math.max(1, editingEntry.qtyMilli),
    );
    setPriceText(formatVndDigitsInput(String(unit)));
    setTotalText(formatVndDigitsInput(String(editingEntry.amount)));
    // Hai effect cùng flush này còn thấy state của render cũ. Đánh dấu bằng
    // ref để effect tự tính không ghi đè tổng tiền giao dịch đang sửa.
    justSeededEditRef.current = true;
    setTotalEdited(true);
    setPriceEdited(true);
    setOccurredAt(toVnIso(editingEntry.occurredAt));
    setNote(editingEntry.note ?? "");
  }, [editingEntry, detailQuery.data]);

  const activePosition = useMemo(
    () =>
      positions.find((p) => p.product === product && p.provider === provider) ??
      null,
    [positions, product, provider],
  );

  const resolvedQuote = useMemo(
    () => pickQuoteForPosition(quotes, positions, provider, product),
    [quotes, positions, provider, product],
  );

  // Điền sẵn giá/chỉ khi chưa sửa tay (theo tiệm + sản phẩm + chiều).
  useEffect(() => {
    if (isEdit || priceEdited) return;
    const suggested = prefillPricePerChi(mode, resolvedQuote);
    setPriceText(
      suggested !== null ? formatVndDigitsInput(String(suggested)) : "",
    );
  }, [isEdit, priceEdited, mode, resolvedQuote]);

  const asset: InvestmentAsset = assetOfProduct(product);
  const qtyMilli = useMemo(
    () =>
      asset === "silver"
        ? parseQtyLuongInput(qtyText)
        : parseQtyChiInput(qtyText),
    [asset, qtyText],
  );
  const pricePerChi = useMemo(
    () => parsePositiveVndInput(priceText),
    [priceText],
  );

  // Tự tính Tổng tiền = số lượng × giá / priceUnitMilli khi người dùng chưa sửa tay ô Tổng tiền.
  useEffect(() => {
    const justSeededEdit = justSeededEditRef.current;
    if (justSeededEdit) justSeededEditRef.current = false;
    if (!shouldAutoComputeEntryTotal({ totalEdited, justSeededEdit })) return;
    const computed = computeEntryTotal(qtyMilli, pricePerChi, asset);
    setTotalText(
      computed !== null ? formatVndDigitsInput(String(computed)) : "",
    );
  }, [totalEdited, qtyMilli, pricePerChi, asset]);

  const totalAmount = useMemo(
    () => parsePositiveVndInput(totalText) ?? 0,
    [totalText],
  );

  const editBaseState = useMemo(() => {
    if (!isEdit || !detailQuery.data || !editingEntry) return null;
    return basePositionForForm(detailQuery.data.entries, editingEntry.id);
  }, [isEdit, detailQuery.data, editingEntry]);

  // Bán khi sửa: tối đa = số đang giữ + số chỉ của chính lần bán này (= editBaseState.heldMilli).
  const availableHeldMilli = isEdit
    ? (editBaseState?.heldMilli ?? 0)
    : (activePosition?.heldMilli ?? 0);
  const availableCost = isEdit
    ? (editBaseState?.cost ?? 0)
    : (activePosition?.cost ?? 0);

  const formIssues = validateInvestmentForm({
    mode,
    qtyMilli,
    amount: totalAmount > 0 ? totalAmount : null,
    occurredAt,
    availableHeldMilli,
    asset,
    ...(isEdit && editingEntry && detailQuery.data
      ? {
          editingEntryId: editingEntry.id,
          existingEntries: detailQuery.data.entries,
        }
      : {}),
  });

  const sellPnl =
    mode === "ban" && qtyMilli !== null && totalAmount > 0
      ? previewRealizedPnl(
          { heldMilli: availableHeldMilli, cost: availableCost },
          qtyMilli,
          totalAmount,
          asset,
        )
      : null;

  const growthImpact = computeGrowthImpact({
    savingJar,
    mode,
    amount: totalAmount,
    qtyMilli,
    originalEntry: editingEntry ?? null,
    product,
  });

  const maxSellMilli = mode === "ban" ? availableHeldMilli : undefined;
  const {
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
  } = useSilverFormHandlers({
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
  });

  const tradeSummary = useMemo(
    () =>
      buildTradeSummary(
        {
          product,
          provider,
          heldMilli:
            activePosition?.heldMilli ?? detailQuery.data?.heldMilli ?? 0,
          cost: activePosition?.cost ?? detailQuery.data?.cost ?? 0,
          avgCostPerChi:
            activePosition?.avgCostPerChi ??
            detailQuery.data?.avgCostPerChi ??
            null,
          avgCostPerUnit:
            activePosition?.avgCostPerUnit ??
            detailQuery.data?.avgCostPerUnit ??
            null,
          ...(isEdit && detailQuery.data?.entries
            ? { entries: detailQuery.data.entries }
            : {}),
        },
        mode,
        qtyMilli,
        totalAmount > 0 ? totalAmount : null,
        editingEntry ?? null,
        {
          unitPrice: pricePerChi,
          savingJar,
        },
      ),
    [
      product,
      provider,
      activePosition,
      detailQuery.data,
      isEdit,
      mode,
      qtyMilli,
      totalAmount,
      editingEntry,
      pricePerChi,
      savingJar,
    ],
  );

  const isFormSeeded = isEdit
    ? seededEditId === params.entryId
    : params.investmentId
      ? seededById
      : true;

  const busy =
    createInvestment.isPending ||
    addEntry.isPending ||
    updateEntry.isPending ||
    deleteEntry.isPending;

  const canSubmit =
    isFormSeeded &&
    !busy &&
    cta.qtyValid &&
    !formIssues.oversell &&
    (!submitted || !formIssues.amount);

  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/dau-tu");

  const handleSave = async () => {
    if (!isFormSeeded) return;
    setSubmitted(true);
    setSaveError(null);
    if (formIssues.qty || formIssues.amount || formIssues.oversell) {
      return;
    }
    if (qtyMilli === null || totalAmount <= 0) return;

    try {
      if (isEdit && editingEntry) {
        await updateEntry.mutateAsync({
          entryId: editingEntry.id,
          patch: {
            qtyMilli,
            amount: totalAmount,
            occurredAt,
            note: note.trim() === "" ? null : note.trim(),
          },
        });
        showToast({ message: "Đã lưu thay đổi", tone: "success" });
        close();
        return;
      }

      let targetInvestmentId =
        activePosition?.id ?? createdPositionIdRef.current;
      if (!targetInvestmentId) {
        const created = await createInvestment.mutateAsync({
          asset,
          product,
          provider,
        });
        targetInvestmentId = created.id;
        createdPositionIdRef.current = created.id;
      }

      await addEntry.mutateAsync({
        investmentId: targetInvestmentId,
        input: {
          kind: mode === "ban" ? "sell" : "buy",
          qtyMilli,
          amount: totalAmount,
          occurredAt,
          note: note.trim() === "" ? null : note.trim(),
        },
      });
      const savedQty = isSilverProduct(product)
        ? formatSilverPieceOrLuong(product, qtyMilli)
        : formatQtyMilli(qtyMilli, "gold");
      showToast({
        message:
          mode === "ban" ? `Đã ghi bán ${savedQty}` : `Đã ghi mua ${savedQty}`,
        tone: "success",
      });
      close();
    } catch (e) {
      setSaveError(
        formatInvestmentActionError(e, { action: "save", isEdit, asset }),
      );
    }
  };

  const handleDelete = async () => {
    if (!editingEntry) return;
    const deletedId = editingEntry.id;
    try {
      await deleteEntry.mutateAsync(deletedId);
      setDeleteOpen(false);
      close();
      showToast({
        message: "Đã xoá lần ghi",
        actionLabel: "Hoàn tác",
        onAction: () => {
          void restoreEntry.mutateAsync(deletedId).catch((e: unknown) => {
            showToast({ message: userMessage(e), tone: "error" });
          });
        },
      });
    } catch (e) {
      setDeleteOpen(false);
      setSaveError(
        formatInvestmentActionError(e, { action: "delete", isEdit, asset }),
      );
    }
  };

  return {
    isEdit,
    editingEntry,
    positions,
    quotes,
    nowVn,
    mode,
    asset,
    product,
    provider,
    silverShops,
    qtyText,
    qtyMilli,
    editingLuong,
    setEditingLuong,
    priceText,
    totalText,
    occurredAt,
    setOccurredAt,
    note,
    setNote,
    shopSheetOpen,
    setShopSheetOpen,
    deleteOpen,
    setDeleteOpen,
    deletePending: deleteEntry.isPending,
    submitted,
    saveError,
    overlay,
    setOverlay,
    rootHeight,
    setRootHeight,
    rootRef,
    availableHeldMilli,
    formIssues,
    sellPnl,
    growthImpact,
    tradeSummary,
    quickChips,
    tenthOptions,
    priceHint,
    isFormSeeded,
    busy,
    canSubmit,
    ctaLabel: cta.label,
    qtyValid: cta.qtyValid,
    close,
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
    handleSave,
    handleDelete,
  };
}

export type InvestmentFormController = ReturnType<typeof useInvestmentForm>;
