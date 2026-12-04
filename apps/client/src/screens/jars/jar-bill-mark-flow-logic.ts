import {
  type BillCandidateView,
  type DataService,
  type JarBill,
  type JarBillItemView,
  type JarBillMark,
  JarsError,
} from "@jars/core";
import { type BillMarkChoice, billMarkChoice } from "./jar-bill-mark-logic";

export type BillMarkToastEvent =
  | { kind: "marked"; billName: string }
  | { kind: "skipped"; billName: string; month: string }
  | { kind: "unmarked" }
  | { kind: "unskipped" };

/** Tạo nội dung toast thống nhất cho mọi thao tác đánh dấu/bỏ qua khoản cố định. */
export function billMarkToastMessage(event: BillMarkToastEvent): string {
  switch (event.kind) {
    case "marked":
      return `Đã đánh dấu chi ${event.billName}`;
    case "skipped":
      return `Đã bỏ qua ${event.billName} tháng ${Number(event.month.slice(5))}`;
    case "unmarked":
      return "Đã bỏ đánh dấu";
    case "unskipped":
      return "Đã huỷ bỏ qua";
  }
}

export function resolveFirstPaidTransactionId(
  item: JarBillItemView,
): string | null {
  return (
    item.marks.find(
      (m) => m.kind === "paid" && m.deletedAt === null && m.transactionId,
    )?.transactionId ?? null
  );
}

export function pickActiveBillCandidate(
  visibleCandidates: readonly BillCandidateView[],
  pickedTxId: string | null,
  conflictOverride: BillCandidateView | null,
): BillCandidateView | null {
  if (conflictOverride && conflictOverride.transactionId === pickedTxId) {
    return conflictOverride;
  }
  return (
    visibleCandidates.find((c) => c.transactionId === pickedTxId) ??
    visibleCandidates[0] ??
    null
  );
}

export async function executeSuggestionMarkBill(params: {
  service: Pick<DataService, "markBillPaid">;
  bill: JarBill;
  month: string;
  transactionId: string;
  amount: number;
  conflictCandidate?: BillCandidateView | null | undefined;
}): Promise<MarkBillPaidOutcome> {
  const item = resolveBillItemForMonth([], params.bill, params.month);
  const candidate: BillCandidateView = params.conflictCandidate ?? {
    transactionId: params.transactionId,
    occurredAt: `${params.month}-01T00:00:00+07:00`,
    date: `${params.month}-01`,
    amount: params.amount,
    note: null,
    categoryId: params.bill.categoryId ?? "",
    categoryName: params.bill.name,
    sameCategory: true,
    amountDiff: 0,
    daysDiff: 0,
    assignedBillId: null,
    assignedBillName: null,
    assignedMonth: null,
  };
  return executeMarkBillPaid({
    service: params.service,
    item,
    candidate,
    currentMonth: params.month,
    confirmedTransfer: Boolean(params.conflictCandidate),
  });
}

export interface BillConflictDetails {
  existingBillId: string;
  existingBillName: string;
  existingMonth: string;
}

export type MarkBillPaidOutcome =
  | { kind: "marked"; mark: JarBillMark }
  | {
      kind: "conflict";
      conflictCandidate: BillCandidateView;
      prompt: BillMarkChoice;
    };

/** Trích thông tin khoản đang giữ giao dịch khi server trả lỗi 409 CONFLICT. */
export function extractBillConflict(err: unknown): BillConflictDetails | null {
  if (!(err instanceof JarsError) || err.code !== "CONFLICT") return null;
  const d = err.details;
  if (typeof d !== "object" || d === null) return null;
  const rec = d as Record<string, unknown>;
  if (
    typeof rec.existingBillId !== "string" ||
    typeof rec.existingBillName !== "string" ||
    typeof rec.existingMonth !== "string"
  ) {
    return null;
  }
  return {
    existingBillId: rec.existingBillId,
    existingBillName: rec.existingBillName,
    existingMonth: rec.existingMonth,
  };
}

/**
 * Đánh dấu một giao dịch là đã chi cho khoản cố định; nếu vướng 409 CONFLICT
 * thì trả về thông tin xung đột để UI hỏi xác nhận trước khi gửi `force: true`.
 */
export async function executeMarkBillPaid(params: {
  service: Pick<DataService, "markBillPaid">;
  item: JarBillItemView;
  candidate: BillCandidateView;
  currentMonth: string;
  confirmedTransfer: boolean;
}): Promise<MarkBillPaidOutcome> {
  const choice = billMarkChoice({
    item: params.item,
    candidate: params.candidate,
    currentMonth: params.currentMonth,
    confirmedTransfer: params.confirmedTransfer,
  });
  try {
    const mark = await params.service.markBillPaid(choice.input);
    return { kind: "marked", mark };
  } catch (err) {
    const details = extractBillConflict(err);
    if (!details) throw err;
    const conflictCandidate: BillCandidateView = {
      ...params.candidate,
      assignedBillId: details.existingBillId,
      assignedBillName: details.existingBillName,
      assignedMonth: details.existingMonth,
    };
    const prompt = billMarkChoice({
      item: params.item,
      candidate: conflictCandidate,
      currentMonth: params.currentMonth,
      confirmedTransfer: true,
    });
    return { kind: "conflict", conflictCandidate, prompt };
  }
}

/** Bỏ toàn bộ đánh dấu `paid` còn sống của khoản trong tháng. */
export async function executeUnmarkAllPaid(
  service: Pick<DataService, "unmarkBill">,
  item: JarBillItemView,
): Promise<void> {
  const paidMarks = item.marks.filter(
    (m) => m.kind === "paid" && m.deletedAt === null,
  );
  for (const mark of paidMarks) {
    await service.unmarkBill(mark.id);
  }
}

/** Huỷ đánh dấu `skip` của khoản trong tháng. */
export async function executeUnskipBill(
  service: Pick<DataService, "unmarkBill">,
  item: JarBillItemView,
): Promise<void> {
  const skipMarks = item.marks.filter(
    (m) => m.kind === "skip" && m.deletedAt === null,
  );
  for (const mark of skipMarks) {
    await service.unmarkBill(mark.id);
  }
}

/** Lấy `JarBillItemView` đúng tháng người dùng đang chọn trong sheet đánh dấu. */
export function resolveBillItemForMonth(
  items: readonly JarBillItemView[],
  bill: JarBill,
  selectedMonth: string,
): JarBillItemView {
  const found = items.find(
    (it) => it.bill.id === bill.id && it.month === selectedMonth,
  );
  if (found) return found;
  return {
    bill,
    month: selectedMonth,
    isPreviousMonth: false,
    dueDate: `${selectedMonth}-${String(bill.dueDay).padStart(2, "0")}`,
    paidAmount: 0,
    paidCount: 0,
    lastPaidDate: null,
    invalidMarkCount: 0,
    skipped: false,
    remaining: bill.amount,
    status: {
      kind: "upcoming",
      dueDate: `${selectedMonth}-${String(bill.dueDay).padStart(2, "0")}`,
      daysUntilDue: 0,
    },
    marks: [],
  };
}
