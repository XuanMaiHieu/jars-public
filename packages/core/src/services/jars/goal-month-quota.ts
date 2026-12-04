import { monthOf } from "../../time";

/** Dữ liệu allocate đã đọc từ DB; module này không truy vấn DB. */
export interface GoalAllocationHistoryRow {
  jarId: string;
  amount: number;
  sourceTxId: string | null;
  sourceOccurredAt: string;
}

export interface GoalMonthQuotaInput {
  entries: readonly GoalAllocationHistoryRow[];
  /** undefined khi chỉ preview khoản thu chưa được lưu. */
  sourceTxId?: string | undefined;
  sourceOccurredAt: string;
}

export interface GoalMonthQuota {
  /** Tiền đã nhận trong cùng tháng VN từ các khoản thu khác (trừ chính khoản đang chia). */
  monthReceivedByGoal: Map<string, number>;
  /** Allocation hiện có của chính khoản thu đang sửa, để trừ khỏi balance. */
  currentAllocationByGoal: Map<string, number>;
}

/**
 * ADR 23: "đã nhận trong tháng" = tổng entry allocate dương (chưa xoá mềm)
 * vào goal có khoản thu nguồn cùng tháng VN, trừ entry của chính khoản đang chia
 * — không phân biệt sớm/muộn.
 */
export function goalMonthQuota({
  entries,
  sourceTxId,
  sourceOccurredAt,
}: GoalMonthQuotaInput): GoalMonthQuota {
  const monthReceivedByGoal = new Map<string, number>();
  const currentAllocationByGoal = new Map<string, number>();
  const feedMonth = monthOf(sourceOccurredAt);

  for (const entry of entries) {
    if (entry.sourceTxId === sourceTxId && sourceTxId !== undefined) {
      currentAllocationByGoal.set(
        entry.jarId,
        (currentAllocationByGoal.get(entry.jarId) ?? 0) + entry.amount,
      );
      continue;
    }
    if (entry.amount > 0 && monthOf(entry.sourceOccurredAt) === feedMonth) {
      monthReceivedByGoal.set(
        entry.jarId,
        (monthReceivedByGoal.get(entry.jarId) ?? 0) + entry.amount,
      );
    }
  }
  return { monthReceivedByGoal, currentAllocationByGoal };
}
