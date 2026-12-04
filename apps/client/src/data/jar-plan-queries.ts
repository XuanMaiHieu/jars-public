// React Query hooks cho khoản cố định (PRD-07) và mục tiêu định kỳ (PRD-08).
import type {
  BillPaidInput,
  BillSkipInput,
  GoalCycleSkipInput,
  JarBillInput,
  JarBillPatch,
} from "@jars/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDataService } from "./data-provider";
import {
  billCandidatesKey,
  billSuggestionKey,
  invalidateJarQueries,
  jarBillsKey,
  transactionBillMarkKey,
} from "./query-keys";

function useInvalidateJars() {
  const qc = useQueryClient();
  return () => invalidateJarQueries(qc);
}

/** Danh sách khoản cố định (một hũ hoặc toàn bộ hũ chi tiêu). */
export function useJarBills(jarId?: string) {
  const service = useDataService();
  return useQuery({
    queryKey: jarBillsKey(jarId ?? null),
    queryFn: () => service.listJarBills(jarId),
  });
}

/** Danh sách giao dịch ứng viên khớp cho một khoản cố định trong tháng `month`. */
export function useBillCandidates(
  billId: string,
  month: string,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useQuery({
    queryKey: billCandidatesKey(billId, month),
    queryFn: () => service.billCandidates(billId, month),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

/** Gợi ý khoản cố định ngay sau khi lưu một giao dịch chi. */
export function useBillSuggestion(
  txId: string | null,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useQuery({
    queryKey: billSuggestionKey(txId ?? ""),
    queryFn: () =>
      txId === null
        ? Promise.resolve(null)
        : service.suggestBillForTransaction(txId),
    enabled: txId !== null && (opts?.enabled ?? true),
  });
}

/** Đọc mark đã chi khoản cố định hiện có của một giao dịch. */
export function useTransactionBillMark(
  txId: string | null,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useQuery({
    queryKey: transactionBillMarkKey(txId ?? ""),
    queryFn: () =>
      txId === null
        ? Promise.resolve(null)
        : service.getTransactionBillMark(txId),
    enabled: txId !== null && (opts?.enabled ?? true),
  });
}

export function useCreateJarBill() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (input: JarBillInput) => service.createJarBill(input),
    onSuccess: invalidate,
  });
}

export function useUpdateJarBill() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (v: { id: string; patch: JarBillPatch }) =>
      service.updateJarBill(v.id, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteJarBill() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (id: string) => service.deleteJarBill(id),
    onSuccess: invalidate,
  });
}

export function useMarkBillPaid() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (input: BillPaidInput) => service.markBillPaid(input),
    onSuccess: invalidate,
  });
}

export function useSkipBill() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (input: BillSkipInput) => service.skipBill(input),
    onSuccess: invalidate,
  });
}

export function useUnmarkBill() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (markId: string) => service.unmarkBill(markId),
    onSuccess: invalidate,
  });
}

export function useSkipGoalCycle() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (input: GoalCycleSkipInput) => service.skipGoalCycle(input),
    onSuccess: invalidate,
  });
}

export function useUnskipGoalCycle() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (input: GoalCycleSkipInput) => service.unskipGoalCycle(input),
    onSuccess: invalidate,
  });
}
