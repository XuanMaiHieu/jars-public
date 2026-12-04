import type {
  BillCandidateView,
  BillPaidInput,
  JarBillItemView,
  TransactionBillSuggestion,
} from "@jars/core";
import { dm, vnd } from "./jar-shared";

export const BILL_MARK_COPY = {
  monthGroupLabel: "Tháng",
  emptyCandidates: "Chưa có giao dịch chi phù hợp trong khoảng thời gian này.",
} as const;

export interface BillCandidateList {
  firstThree: BillCandidateView[];
  all: BillCandidateView[];
  moreLabel: string | null;
}

export interface BillMarkChoice {
  question: string | null;
  transferNote: string | null;
  buttonLabel: string;
  input: BillPaidInput;
}

export function billMarkMonths(
  item: JarBillItemView,
  currentMonth: string,
): { month: string; label: string }[] {
  const choices = [];
  if (
    item.bill.startMonth <= currentMonth &&
    (item.bill.endMonth === null || item.bill.endMonth >= currentMonth)
  ) {
    choices.push({
      month: currentMonth,
      label: `Tháng ${Number(currentMonth.slice(5))}`,
    });
  }
  const previous = previousMonth(currentMonth);
  if (
    item.bill.startMonth <= previous &&
    (item.bill.endMonth === null || item.bill.endMonth >= previous)
  ) {
    choices.push({
      month: previous,
      label: `Tháng ${Number(previous.slice(5))} (muộn)`,
    });
  }
  return choices;
}

export function billCandidateList(
  candidates: readonly BillCandidateView[],
): BillCandidateList {
  return {
    firstThree: candidates.slice(0, 3),
    all: [...candidates],
    moreLabel:
      candidates.length > 3
        ? `Xem tất cả giao dịch hợp lệ (${candidates.length})`
        : null,
  };
}

export function billMarkChoice(params: {
  item: JarBillItemView;
  candidate: BillCandidateView;
  currentMonth: string;
  confirmedTransfer?: boolean;
}): BillMarkChoice {
  const { item, candidate, currentMonth } = params;
  const assignedElsewhere =
    candidate.assignedBillId !== null &&
    candidate.assignedBillId !== item.bill.id;
  const name = item.bill.name;
  const question = assignedElsewhere
    ? `Giao dịch này đang gắn cho ${candidate.assignedBillName ?? "khoản khác"} tháng ${Number((candidate.assignedMonth ?? currentMonth).slice(5))} — chuyển sang ${name}?`
    : null;
  return {
    question,
    transferNote: assignedElsewhere
      ? `${candidate.assignedBillName ?? "Khoản khác"} sẽ quay lại "chưa chi".`
      : null,
    buttonLabel: assignedElsewhere
      ? `Chuyển sang ${name}`
      : item.month !== currentMonth
        ? `Đánh dấu cho tháng ${Number(item.month.slice(5))}`
        : "Đánh dấu đã chi",
    input: {
      billId: item.bill.id,
      month: item.month,
      transactionId: candidate.transactionId,
      ...(assignedElsewhere && params.confirmedTransfer ? { force: true } : {}),
    },
  };
}

export function canSkipBill(item: JarBillItemView): boolean {
  return item.paidAmount === 0 && item.status.kind !== "skipped";
}

export function billSuggestionDisplay(suggestion: TransactionBillSuggestion): {
  question: string;
  action: string;
  otherAction: string | null;
  dismissAction: string;
} {
  return {
    question: `Đánh dấu là ${suggestion.primary.name} tháng ${Number(suggestion.month.slice(5))}?`,
    action: "Đánh dấu",
    otherAction: suggestion.others.length > 0 ? "Khoản khác" : null,
    dismissAction: "Thôi",
  };
}

export function billCandidateHint(
  categoryName: string,
  currentMonth: string,
  selectedMonth: string,
): string {
  const monthNumber = Number(selectedMonth.slice(5));
  const window =
    selectedMonth === currentMonth
      ? `trong tháng ${monthNumber}, chưa đánh dấu`
      : `trong tháng ${monthNumber} hoặc 7 ngày đầu tháng ${Number(currentMonth.slice(5))}`;
  return `Giao dịch chi ${categoryName} ${window}`;
}

function previousMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5));
  return number === 1
    ? `${year - 1}-12`
    : `${year}-${String(number - 1).padStart(2, "0")}`;
}

export function billCandidateRowDisplay(
  cand: BillCandidateView,
  billId: string,
): {
  title: string;
  subtitle: string;
  linkedWarning: string | null;
  amountText: string;
} {
  const linkedOther =
    cand.assignedBillId !== null && cand.assignedBillId !== billId;
  return {
    title: `${dm(cand.date)} · ${cand.note?.trim() || cand.categoryName}`,
    subtitle: cand.sameCategory
      ? cand.categoryName
      : `${cand.categoryName} · khác danh mục`,
    linkedWarning: linkedOther
      ? `Đang gắn cho ${cand.assignedBillName ?? "khoản khác"}`
      : null,
    amountText: vnd(cand.amount),
  };
}

export function billMarkPanelTitle(name: string, amount: number): string {
  return `Đánh dấu ${name} · ${vnd(amount)}`;
}

export function billMarkSheetTitle(name: string, amount: number): string {
  return `${name} · ${vnd(amount)}`;
}

export function billSuggestionSavedLine(
  amount: number,
  jarName?: string,
): string {
  return `Đã lưu chi ${vnd(amount)}${jarName ? ` · ${jarName}` : ""}`;
}
