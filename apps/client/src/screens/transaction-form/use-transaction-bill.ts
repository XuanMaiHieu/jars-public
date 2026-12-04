import type { JarBill, JarBillMark, JarView } from "@jars/core";
import {
  type MutableRefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useJarBills,
  useTransactionBillMark,
} from "../../data/jar-plan-queries";
import {
  buildTransactionBillModel,
  resolveAutoFillAmount,
  type TransactionBillModel,
  type TransactionBillOption,
  type TransactionBillSelection,
} from "./transaction-bill-logic";

export interface UseTransactionBillParams {
  txId: string | undefined;
  type: "income" | "expense";
  categoryId: string | null;
  occurredAt: string;
  todayVn: string;
  liveAmount: number;
  jar: JarView | null;
  originalAmount?: number | undefined;
  onAutoFillAmount: (amount: number) => void;
}

export interface UseTransactionBillResult {
  model: TransactionBillModel | null;
  existingMark: JarBillMark | null;
  selection: TransactionBillSelection;
  isMarkingPending: boolean;
  sheetOpen: boolean;
  openSheet: () => void;
  closeSheet: () => void;
  selectMonth: (month: string) => void;
  toggleBill: (option: TransactionBillOption) => void;
  pickBill: (option: TransactionBillOption) => void;
  clearBill: () => void;
}

function useBillSelectionSync(params: {
  existingMark: JarBillMark | null;
  type: "income" | "expense";
  occurredAt: string;
  jar: JarView | null;
  allJarBills: readonly JarBill[];
  billsFetched: boolean;
  selection: TransactionBillSelection;
  touchedRef: MutableRefObject<boolean>;
  setSelection: (s: TransactionBillSelection) => void;
  setActiveMonth: (fn: (cur: string) => string) => void;
  closeSheet: () => void;
}) {
  const hydratedRef = useRef<string | null>(null);
  const { existingMark, type, occurredAt, jar, allJarBills, selection } =
    params;

  useEffect(() => {
    if (!existingMark || params.touchedRef.current) return;
    if (hydratedRef.current === existingMark.id) return;
    hydratedRef.current = existingMark.id;
    params.setSelection({
      billId: existingMark.billId,
      month: existingMark.month,
    });
    params.setActiveMonth(() => existingMark.month);
  }, [
    existingMark,
    params.setActiveMonth,
    params.setSelection,
    params.touchedRef,
  ]);

  useEffect(() => {
    if (type !== "expense") {
      params.setSelection(null);
      params.closeSheet();
    }
  }, [type, params.closeSheet, params.setSelection]);

  useEffect(() => {
    const txMonth = occurredAt.slice(0, 7);
    params.setActiveMonth((cur) =>
      cur === txMonth || cur > txMonth ? txMonth : cur,
    );
  }, [occurredAt, params.setActiveMonth]);

  useEffect(() => {
    if (!selection || !jar || jar.kind !== "spend" || !params.billsFetched)
      return;
    const ok =
      allJarBills.some(
        (b) => b.id === selection.billId && b.jarId === jar.id,
      ) || jar.bills?.items.some((i) => i.bill.id === selection.billId);
    if (!ok) params.setSelection(null);
  }, [allJarBills, jar, params.billsFetched, params.setSelection, selection]);
}

/** Quản lý trạng thái tích chọn khoản cố định trong form thêm/sửa giao dịch. */
export function useTransactionBill(
  params: UseTransactionBillParams,
): UseTransactionBillResult {
  const { txId, type, occurredAt, jar, liveAmount, onAutoFillAmount } = params;
  const isSpendJar = type === "expense" && jar?.kind === "spend";
  const jarBillsQuery = useJarBills(isSpendJar ? jar.id : undefined);
  const existingMarkQuery = useTransactionBillMark(txId ?? null, {
    enabled: txId !== undefined && type === "expense",
  });
  const existingMark = existingMarkQuery.data ?? null;
  const [selection, setSelection] = useState<TransactionBillSelection>(null);
  const [activeMonth, setActiveMonth] = useState(() => occurredAt.slice(0, 7));
  const [sheetOpen, setSheetOpen] = useState(false);
  const touchedRef = useRef(false);
  const allJarBills = jarBillsQuery.data ?? [];

  useBillSelectionSync({
    existingMark,
    type,
    occurredAt,
    jar,
    allJarBills,
    billsFetched: jarBillsQuery.isFetched,
    selection,
    touchedRef,
    setSelection,
    setActiveMonth,
    closeSheet: () => setSheetOpen(false),
  });

  const model = useMemo(
    () =>
      buildTransactionBillModel({
        type,
        categoryId: params.categoryId,
        occurredAt,
        todayVn: params.todayVn,
        liveAmount,
        jar,
        allJarBills,
        activeMonth,
        selection,
        existingMark,
        originalAmount: params.originalAmount,
      }),
    [
      type,
      params.categoryId,
      occurredAt,
      params.todayVn,
      liveAmount,
      jar,
      allJarBills,
      activeMonth,
      selection,
      existingMark,
      params.originalAmount,
    ],
  );

  const pickBill = (option: TransactionBillOption) => {
    touchedRef.current = true;
    setSelection({
      billId: option.billId,
      month: model?.activeMonth ?? activeMonth,
    });
    const autoAmt = resolveAutoFillAmount(liveAmount, option);
    if (autoAmt !== null) onAutoFillAmount(autoAmt);
    setSheetOpen(false);
  };

  const clearBill = () => {
    touchedRef.current = true;
    setSelection(null);
    setSheetOpen(false);
  };

  return {
    model,
    existingMark,
    selection,
    isMarkingPending: existingMarkQuery.isPending,
    sheetOpen,
    openSheet: () => setSheetOpen(true),
    closeSheet: () => setSheetOpen(false),
    selectMonth: (month) => {
      touchedRef.current = true;
      setActiveMonth(month);
    },
    toggleBill: (opt) => (opt.isSelected ? clearBill() : pickBill(opt)),
    pickBill,
    clearBill,
  };
}
