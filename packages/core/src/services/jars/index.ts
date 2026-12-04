import type { JarsDb } from "../../db";
import type { JarAmountLine } from "../../domain/types";
import type { ServiceContext } from "../context";
import {
  applyAllocation,
  previewAllocation,
  seedJars,
  transferBetweenJars,
} from "./allocation";
import { reorderJars, setCategoryJar, setTransactionJar } from "./assignments";
import {
  getTransactionBillMark,
  markBillPaid,
  skipBill,
  unmarkBill,
} from "./bill-marks";
import { billCandidates, suggestBillForTransaction } from "./bill-queries";
import {
  createJarBill,
  deleteJarBill,
  listJarBills,
  updateJarBill,
} from "./bills";
import { skipGoalCycle, unskipGoalCycle } from "./goal-cycles";
import {
  deleteIncomeRule,
  earlierAllocateDeletedAt,
  listIncomeRules,
  listUnallocatedIncomeRows,
  onIncomeTransactionOccurredAtUpdated,
  onIncomeTransactionRestored,
  onIncomeTransactionSoftDeleted,
  saveIncomeRule,
} from "./income-rules";
import { getJarDetail, listJarsOverview } from "./ledger-queries";
import { createJar, restoreJar, softDeleteJar, updateJar } from "./lifecycle";

export {
  earlierAllocateDeletedAt,
  onIncomeTransactionOccurredAtUpdated,
  onIncomeTransactionRestored,
  onIncomeTransactionSoftDeleted,
};

export function createJarService(db: JarsDb, ctx: ServiceContext) {
  return {
    list: (q?: { month?: string }) =>
      listJarsOverview(db, ctx, listUnallocatedIncomeRows(db).length, q),
    get: (id: string, q?: { month?: string }) => getJarDetail(db, ctx, id, q),
    create: (input: unknown) => createJar(db, ctx, input),
    update: (id: string, patch: unknown) => updateJar(db, ctx, id, patch),
    softDelete: (id: string, input?: unknown) =>
      softDeleteJar(db, ctx, id, input),
    restore: (id: string) => restoreJar(db, ctx, id),
    reorder: (ids: string[]) => reorderJars(db, ctx, ids),
    setCategoryJar: (categoryId: string, jarId: string | null) =>
      setCategoryJar(db, ctx, categoryId, jarId),
    setTransactionJar: (transactionId: string, jarId: string | null) =>
      setTransactionJar(db, ctx, transactionId, jarId),
    listIncomeRules: () => listIncomeRules(db),
    saveIncomeRule: (input: unknown) => saveIncomeRule(db, ctx, input),
    deleteIncomeRule: (id: string) => deleteIncomeRule(db, ctx, id),
    previewAllocation: (q: unknown) => previewAllocation(db, ctx, q),
    applyAllocation: (txId: string, lines: JarAmountLine[]) =>
      applyAllocation(db, ctx, txId, lines),
    transferBetweenJars: (input: unknown) =>
      transferBetweenJars(db, ctx, input),
    seedJars: (lines: JarAmountLine[]) => seedJars(db, ctx, lines),
    listUnallocatedIncome: () => listUnallocatedIncomeRows(db),
    listBills: (jarId?: string) => listJarBills(db, jarId),
    createBill: (input: unknown) => createJarBill(db, ctx, input),
    updateBill: (id: string, patch: unknown) =>
      updateJarBill(db, ctx, id, patch),
    deleteBill: (id: string) => deleteJarBill(db, ctx, id),
    markBillPaid: (input: unknown) => markBillPaid(db, ctx, input),
    skipBill: (input: unknown) => skipBill(db, ctx, input),
    unmarkBill: (markId: string) => unmarkBill(db, ctx, markId),
    billCandidates: (billId: string, month: string) =>
      billCandidates(db, ctx, billId, month),
    suggestBillForTransaction: (txId: string) =>
      suggestBillForTransaction(db, ctx, txId),
    getTransactionBillMark: (txId: string) => getTransactionBillMark(db, txId),
    skipGoalCycle: (input: unknown) => skipGoalCycle(db, ctx, input),
    unskipGoalCycle: (input: unknown) => unskipGoalCycle(db, ctx, input),
  };
}

export type JarService = ReturnType<typeof createJarService>;
