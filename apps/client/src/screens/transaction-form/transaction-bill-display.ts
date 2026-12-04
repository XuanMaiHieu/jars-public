import type { JarBill, JarBillItemView } from "@jars/core";
import { vnd } from "../jars/jar-shared";

export type BillSubTone = "ok" | "warn" | "normal" | "muted";

export type TransactionBillSelection = { billId: string; month: string } | null;

export interface TransactionBillOption {
  billId: string;
  name: string;
  amount: number;
  remaining: number;
  sameCategory: boolean;
  isDone: boolean;
  isSkipped: boolean;
  isSelected: boolean;
  subText: string;
  subTone: BillSubTone;
  amountText: string;
  fillAmount: number;
}

export interface TransactionBillMonthTab {
  month: string;
  fullLabel: string;
  shortLabel: string;
  isPrev: boolean;
  selected: boolean;
}

export interface TransactionBillModel {
  jarId: string;
  jarName: string;
  activeMonth: string;
  isOldMonth: boolean;
  monthTabs: readonly TransactionBillMonthTab[];
  sameCatItems: readonly TransactionBillOption[];
  otherItems: readonly TransactionBillOption[];
  doneItems: readonly TransactionBillOption[];
  selectedOption: TransactionBillOption | null;
  singleQuickOption: TransactionBillOption | null;
  previewText: string | null;
  previewTone: BillSubTone;
  isZeroAmount: boolean;
}

export type BillMarkSaveAction =
  | { kind: "none" }
  | { kind: "unmark"; markId: string }
  | { kind: "mark"; billId: string; month: string; force: boolean };

export interface BillOptionMeta {
  subText: string;
  subTone: BillSubTone;
  previewText: string;
  previewTone: BillSubTone;
}

/** Định dạng chuỗi tháng ngắn/đầy đủ cho bộ chuyển tháng khoản cố định. */
export function formatBillMonthLabels(
  month: string,
  isPrev: boolean,
): { fullLabel: string; shortLabel: string } {
  const monthNum = Number(month.slice(5, 7));
  const suffix = isPrev ? " (muộn)" : "";
  return {
    fullLabel: `Tháng ${monthNum}${suffix}`,
    shortLabel: `T${monthNum}${suffix}`,
  };
}

export function buildBillMonthTabs(
  txMonth: string,
  prevTxMonth: string,
  activeMonth: string,
): TransactionBillMonthTab[] {
  const cur = formatBillMonthLabels(txMonth, false);
  const prev = formatBillMonthLabels(prevTxMonth, true);
  return [
    {
      month: txMonth,
      ...cur,
      isPrev: false,
      selected: activeMonth === txMonth,
    },
    {
      month: prevTxMonth,
      ...prev,
      isPrev: true,
      selected: activeMonth === prevTxMonth,
    },
  ];
}

/** Tính mô tả phụ và xem trước tác động số tiền cho 1 khoản cố định trong form. */
export function buildBillOptionMeta(params: {
  bill: JarBill;
  itemView: JarBillItemView | undefined;
  isOldMonth: boolean;
  isSelected: boolean;
  month: string;
  liveAmount: number;
  paidExcludingThisTx: number;
  remaining: number;
}): BillOptionMeta {
  const preview = resolveAmountPreview({
    billAmount: params.bill.amount,
    remaining: params.remaining,
    paidExcludingThisTx: params.paidExcludingThisTx,
    liveAmount: params.liveAmount,
    isOldMonth: params.isOldMonth,
  });
  if (params.isSelected) {
    return {
      subText: preview.previewText,
      subTone: preview.previewTone,
      ...preview,
    };
  }
  const base = resolveUnselectedMeta(params);
  return { ...base, ...preview };
}

function resolveUnselectedMeta(params: {
  bill: JarBill;
  itemView: JarBillItemView | undefined;
  isOldMonth: boolean;
  month: string;
}): { subText: string; subTone: BillSubTone } {
  const { bill, itemView, isOldMonth, month } = params;
  if (isOldMonth) {
    return {
      subText: `Tháng ${Number(month.slice(5, 7))} · Đã thiết lập`,
      subTone: "muted",
    };
  }
  if (itemView?.skipped) {
    return { subText: "Bỏ qua tháng này · Chọn sẽ ghi đè", subTone: "muted" };
  }
  if (itemView && itemView.remaining === 0) {
    return { subText: `Đã chi đủ ${vnd(bill.amount)}`, subTone: "ok" };
  }
  const dayText = `Ngày ${bill.dueDay}`;
  if (itemView?.status.kind === "overdue") {
    return {
      subText: `${dayText} · Quá ${itemView.status.daysOverdue} ngày`,
      subTone: "warn",
    };
  }
  if (itemView?.status.kind === "underpaid") {
    return {
      subText: `${dayText} · Chi thiếu ${vnd(itemView.status.shortfall)}`,
      subTone: "normal",
    };
  }
  return { subText: dayText, subTone: "muted" };
}

function resolveAmountPreview(params: {
  billAmount: number;
  remaining: number;
  paidExcludingThisTx: number;
  liveAmount: number;
  isOldMonth: boolean;
}): { previewText: string; previewTone: BillSubTone } {
  const { billAmount, remaining, paidExcludingThisTx, liveAmount, isOldMonth } =
    params;
  if (isOldMonth) {
    return {
      previewText: `${vnd(billAmount)} · Đang gắn`,
      previewTone: "normal",
    };
  }
  if (liveAmount <= 0) {
    const target = remaining > 0 ? remaining : billAmount;
    return {
      previewText: `Còn phải chi ${vnd(target)}`,
      previewTone: "normal",
    };
  }
  const totalAfter = paidExcludingThisTx + liveAmount;
  if (totalAfter === billAmount) {
    return { previewText: `Đủ khoản ${vnd(billAmount)}`, previewTone: "ok" };
  }
  if (totalAfter < billAmount) {
    return {
      previewText: `Chi thiếu ${vnd(billAmount - totalAfter)}`,
      previewTone: "normal",
    };
  }
  return {
    previewText: `Chi dư ${vnd(totalAfter - billAmount)}`,
    previewTone: "ok",
  };
}
