import type { DataService } from "@jars/core";
import { requestIncomeSplit } from "../jars/pending-split-store";

/** Xử lý hậu lưu giao dịch: hỏi chia thu nhập (khoản cố định đã tích ngay trong form). */
export async function runPostSaveHooks(params: {
  service: Pick<DataService, "previewAllocation">;
  savedId: string;
  type: "income" | "expense";
  amount: number;
  categoryId: string;
  categoryName?: string | undefined;
  jarName?: string | undefined;
  original?: { amount: number; categoryId: string } | undefined;
}): Promise<void> {
  const { service, savedId, type, amount, categoryId, original } = params;
  if (type !== "income") return;

  const shouldAskSplit =
    !original ||
    original.amount !== amount ||
    original.categoryId !== categoryId;
  if (!shouldAskSplit) return;
  try {
    const preview = await service.previewAllocation({ txId: savedId });
    if (preview.ruleId !== null) {
      requestIncomeSplit({
        txId: savedId,
        categoryName: params.categoryName,
        amount,
      });
    }
  } catch {
    // Không chặn luồng lưu nếu preview lỗi.
  }
}
