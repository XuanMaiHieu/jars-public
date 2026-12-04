import {
  addMonths,
  isBillActiveInMonth,
  type JarBill,
  type JarBillItemView,
  type JarBillMark,
  type JarView,
} from "@jars/core";
import { vnd } from "../jars/jar-shared";
import {
  type BillMarkSaveAction,
  type BillSubTone,
  buildBillMonthTabs,
  buildBillOptionMeta,
  type TransactionBillModel,
  type TransactionBillMonthTab,
  type TransactionBillOption,
  type TransactionBillSelection,
} from "./transaction-bill-display";

export type {
  BillMarkSaveAction,
  BillSubTone,
  TransactionBillModel,
  TransactionBillMonthTab,
  TransactionBillOption,
  TransactionBillSelection,
};

export interface BuildTransactionBillParams {
  type: "income" | "expense";
  categoryId: string | null;
  occurredAt: string;
  todayVn: string;
  liveAmount: number;
  jar: JarView | null;
  allJarBills: readonly JarBill[];
  activeMonth: string;
  selection: TransactionBillSelection;
  existingMark: JarBillMark | null;
  originalAmount?: number | undefined;
}

/** Ngày giao dịch hợp lệ để đánh dấu đã chi khoản cố định (`startDate <= txDate <= today`). */
export function isBillDateEligible(
  occurredAt: string,
  jarStartDate: string,
  todayVn: string,
): boolean {
  const txDate = occurredAt.slice(0, 10);
  return txDate >= jarStartDate && txDate <= todayVn;
}

/** Tự điền số tiền còn phải chi khi ô số tiền đang bằng 0; giữ nguyên nếu đã nhập. */
export function resolveAutoFillAmount(
  currentAmount: number,
  option: Pick<TransactionBillOption, "fillAmount">,
): number | null {
  if (currentAmount !== 0 || option.fillAmount <= 0) return null;
  return option.fillAmount;
}

/** Quyết định thao tác `markBillPaid` / `unmarkBill` khi lưu giao dịch. */
export function planBillMarkAction(params: {
  existingMark: JarBillMark | null;
  selection: TransactionBillSelection;
  isEligible: boolean;
}): BillMarkSaveAction {
  const { existingMark, selection, isEligible } = params;
  if (!isEligible || selection === null) {
    return existingMark
      ? { kind: "unmark", markId: existingMark.id }
      : { kind: "none" };
  }
  if (
    existingMark &&
    existingMark.billId === selection.billId &&
    existingMark.month === selection.month
  ) {
    return { kind: "none" };
  }
  return {
    kind: "mark",
    billId: selection.billId,
    month: selection.month,
    force: existingMark !== null,
  };
}

/** Dựng model hiển thị khối Khoản cố định trong form thêm/sửa giao dịch. */
export function buildTransactionBillModel(
  params: BuildTransactionBillParams,
): TransactionBillModel | null {
  const { jar, type, categoryId, occurredAt, todayVn, allJarBills } = params;
  if (type !== "expense" || !categoryId || !jar) return null;
  if (jar.kind !== "spend" || jar.status === "closed") return null;
  if (!isBillDateEligible(occurredAt, jar.startDate, todayVn)) return null;
  const txMonth = occurredAt.slice(0, 7);
  const prevTxMonth = addMonths(txMonth, -1);
  if (!hasAnyBillForMonths(allJarBills, jar, [txMonth, prevTxMonth])) {
    return null;
  }
  const activeMonth =
    params.activeMonth === prevTxMonth ? prevTxMonth : txMonth;
  const curJarMonth = jar.bills?.month ?? todayVn.slice(0, 7);
  const isOldMonth =
    activeMonth !== curJarMonth && activeMonth !== addMonths(curJarMonth, -1);
  const options = collectOptionsForMonth({
    ...params,
    jar,
    categoryId,
    activeMonth,
    isOldMonth,
  });
  const selectedOption = options.find((o) => o.isSelected) ?? null;
  const sameCatItems = options.filter(
    (o) => (!o.isDone && o.sameCategory) || o.isSelected,
  );
  const otherItems = options.filter(
    (o) => !o.isDone && !o.sameCategory && !o.isSelected,
  );
  const doneItems = options.filter((o) => o.isDone && !o.isSelected);
  return {
    jarId: jar.id,
    jarName: jar.name,
    activeMonth,
    isOldMonth,
    monthTabs: buildBillMonthTabs(txMonth, prevTxMonth, activeMonth),
    sameCatItems,
    otherItems,
    doneItems,
    selectedOption,
    singleQuickOption:
      sameCatItems.length === 1 ? (sameCatItems[0] ?? null) : null,
    previewText: selectedOption?.subText ?? null,
    previewTone: selectedOption?.subTone ?? "normal",
    isZeroAmount: params.liveAmount === 0,
  };
}

function hasAnyBillForMonths(
  allJarBills: readonly JarBill[],
  jar: JarView,
  months: readonly [string, string],
): boolean {
  if ((jar.bills?.items.length ?? 0) > 0) return true;
  return allJarBills.some(
    (b) =>
      b.jarId === jar.id &&
      (isBillActiveInMonth(b, months[0]) || isBillActiveInMonth(b, months[1])),
  );
}

function collectOptionsForMonth(
  params: BuildTransactionBillParams & {
    jar: JarView;
    categoryId: string;
    activeMonth: string;
    isOldMonth: boolean;
  },
): TransactionBillOption[] {
  const { jar, allJarBills, activeMonth, selection, existingMark } = params;
  const itemByBillId = new Map<string, JarBillItemView>();
  for (const item of jar.bills?.items ?? []) {
    if (item.month === activeMonth) itemByBillId.set(item.bill.id, item);
  }

  const billMap = new Map<string, JarBill>();
  for (const b of allJarBills) {
    if (b.jarId === jar.id && isBillActiveInMonth(b, activeMonth)) {
      billMap.set(b.id, b);
    }
  }
  for (const item of itemByBillId.values()) {
    billMap.set(item.bill.id, item.bill);
  }

  const options = [...billMap.values()].map((bill) =>
    toBillOption(bill, itemByBillId.get(bill.id), {
      categoryId: params.categoryId,
      activeMonth,
      isOldMonth: params.isOldMonth,
      liveAmount: params.liveAmount,
      selection,
      existingMark,
      originalAmount: params.originalAmount ?? 0,
    }),
  );

  options.sort((a, b) => compareOptions(a, b, params.liveAmount));
  return options;
}

function toBillOption(
  bill: JarBill,
  itemView: JarBillItemView | undefined,
  ctx: {
    categoryId: string;
    activeMonth: string;
    isOldMonth: boolean;
    liveAmount: number;
    selection: TransactionBillSelection;
    existingMark: JarBillMark | null;
    originalAmount: number;
  },
): TransactionBillOption {
  const state = computeOptionState(bill, itemView, ctx);
  const meta = buildBillOptionMeta({
    bill,
    itemView,
    isOldMonth: ctx.isOldMonth,
    isSelected: state.isSelected,
    month: ctx.activeMonth,
    liveAmount: ctx.liveAmount,
    paidExcludingThisTx: state.paidExcludingThisTx,
    remaining: state.remaining,
  });
  return {
    billId: bill.id,
    name: bill.name,
    amount: bill.amount,
    remaining: state.remaining,
    sameCategory: bill.categoryId === ctx.categoryId,
    isDone: state.isDone,
    isSkipped: state.isSkipped,
    isSelected: state.isSelected,
    subText: meta.subText,
    subTone: meta.subTone,
    amountText: vnd(state.fillAmount),
    fillAmount: state.fillAmount,
  };
}

function computeOptionState(
  bill: JarBill,
  itemView: JarBillItemView | undefined,
  ctx: {
    activeMonth: string;
    isOldMonth: boolean;
    selection: TransactionBillSelection;
    existingMark: JarBillMark | null;
    originalAmount: number;
  },
) {
  const isSelected =
    ctx.selection?.billId === bill.id &&
    ctx.selection.month === ctx.activeMonth;
  const isExistingMatch =
    ctx.existingMark?.billId === bill.id &&
    ctx.existingMark.month === ctx.activeMonth;
  const paidBeforeEdit = itemView?.paidAmount ?? 0;
  const paidExcludingThisTx = isExistingMatch
    ? Math.max(0, paidBeforeEdit - ctx.originalAmount)
    : paidBeforeEdit;
  const remaining = ctx.isOldMonth
    ? bill.amount
    : Math.max(0, bill.amount - paidExcludingThisTx);
  const isSkipped = Boolean(itemView?.skipped && paidExcludingThisTx === 0);
  const isDone =
    !ctx.isOldMonth &&
    (isSkipped || (itemView !== undefined && remaining === 0));
  return {
    isSelected,
    paidExcludingThisTx,
    remaining,
    isSkipped,
    isDone,
    fillAmount: remaining > 0 ? remaining : bill.amount,
  };
}

function compareOptions(
  a: TransactionBillOption,
  b: TransactionBillOption,
  liveAmount: number,
): number {
  if (liveAmount > 0) {
    const diffA = Math.abs(a.fillAmount - liveAmount);
    const diffB = Math.abs(b.fillAmount - liveAmount);
    if (diffA !== diffB) return diffA - diffB;
  }
  return a.name.localeCompare(b.name, "vi");
}
