import type {
  BillPaidInput,
  DataService,
  JarBillMark,
  JarView,
  TransactionInput,
} from "@jars/core";
import type { JarImpactModel } from "../jar-impact/jar-impact-logic";
import { runPostSaveHooks } from "./post-save-logic";
import {
  isBillDateEligible,
  planBillMarkAction,
  type TransactionBillModel,
  type TransactionBillSelection,
} from "./transaction-bill-logic";

export interface ExecuteTransactionSaveParams {
  service: Pick<DataService, "previewAllocation" | "listCheckpoints">;
  transactionId?: string | undefined;
  input: TransactionInput;
  type: "income" | "expense";
  overrideJarId: string | null | undefined;
  categoryName?: string | undefined;
  jarImpact: JarImpactModel | null;
  effectiveJar: JarView | null;
  todayVn: string;
  existingMark: JarBillMark | null;
  billSelection: TransactionBillSelection;
  billModel: TransactionBillModel | null;
  original?:
    | { amount: number; categoryId: string; occurredAt: string }
    | undefined;
  mutations: {
    createTx: (input: TransactionInput) => Promise<{ id: string }>;
    updateTx: (v: {
      id: string;
      patch: TransactionInput;
    }) => Promise<{ id: string }>;
    setTxJar: (v: {
      transactionId: string;
      jarId: string | null;
    }) => Promise<void>;
    markBillPaid: (input: BillPaidInput) => Promise<unknown>;
    unmarkBill: (markId: string) => Promise<void>;
  };
  staleNotice: (occurredAts: string[]) => Promise<string | null>;
}

export interface ExecuteTransactionSaveResult {
  savedId: string;
  billNotice: string | null;
  staleNotice: string | null;
}

/** Lưu giao dịch, gán hũ override, cập nhật mark khoản cố định và chạy hậu lưu. */
export async function executeTransactionSave(
  p: ExecuteTransactionSaveParams,
): Promise<ExecuteTransactionSaveResult> {
  const savedId = p.transactionId
    ? (await p.mutations.updateTx({ id: p.transactionId, patch: p.input })).id
    : (await p.mutations.createTx(p.input)).id;

  if (p.type === "expense" && p.overrideJarId !== undefined) {
    await p.mutations.setTxJar({
      transactionId: savedId,
      jarId: p.overrideJarId,
    });
  }

  const billNotice = await syncBillMarkAfterSave(p, savedId);

  await runPostSaveHooks({
    service: p.service,
    savedId,
    type: p.type,
    amount: p.input.amount,
    categoryId: p.input.categoryId,
    categoryName: p.categoryName,
    jarName: p.jarImpact?.jarName,
    original: p.original
      ? { amount: p.original.amount, categoryId: p.original.categoryId }
      : undefined,
  });

  const notice = await p.staleNotice(
    p.original
      ? [p.input.occurredAt, p.original.occurredAt]
      : [p.input.occurredAt],
  );

  return { savedId, billNotice, staleNotice: notice };
}

async function syncBillMarkAfterSave(
  p: ExecuteTransactionSaveParams,
  savedId: string,
): Promise<string | null> {
  const isSpend =
    p.type === "expense" &&
    p.effectiveJar !== null &&
    p.effectiveJar.kind === "spend" &&
    p.effectiveJar.status !== "closed";
  const isEligible =
    isSpend &&
    p.effectiveJar !== null &&
    isBillDateEligible(p.input.occurredAt, p.effectiveJar.startDate, p.todayVn);

  const action = planBillMarkAction({
    existingMark: p.existingMark,
    selection: p.billSelection,
    isEligible,
  });

  if (action.kind === "none") return null;
  try {
    if (action.kind === "unmark") {
      await p.mutations.unmarkBill(action.markId);
      return p.existingMark ? "Đã bỏ đánh dấu khoản" : null;
    }
    await p.mutations.markBillPaid({
      billId: action.billId,
      month: action.month,
      transactionId: savedId,
      ...(action.force ? { force: true } : {}),
    });
    const name = p.billModel?.selectedOption?.name;
    return name ? `Đánh dấu ${name}` : "Đã đánh dấu khoản cố định";
  } catch {
    return "Chưa đánh dấu được khoản cố định — vào hũ để đánh dấu lại";
  }
}
