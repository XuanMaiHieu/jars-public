import type { JarBill, JarBillItemView } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useDataService } from "../../data/data-provider";
import { userMessage } from "../../data/errors";
import { invalidateJarQueries } from "../../data/query-keys";
import {
  billMarkToastMessage,
  executeUnmarkAllPaid,
  executeUnskipBill,
  resolveFirstPaidTransactionId,
} from "./jar-bill-mark-flow-logic";
import type { BillAction } from "./jar-bill-status-logic";
import { useBillActionSkip } from "./use-bill-action-skip";

/** Điều phối các hành động nhanh trên từng khoản cố định trong bảng/danh sách. */
export function useBillActions(params: {
  onOpenMark: (item: JarBillItemView) => void;
  onOpenEdit: (bill: JarBill, paidAmount: number) => void;
}) {
  const { showToast } = useToast();
  const router = useRouter();
  const service = useDataService();
  const qc = useQueryClient();
  const skip = useBillActionSkip();

  const onError = (e: unknown) =>
    showToast({ message: userMessage(e), tone: "error" });

  return (item: JarBillItemView, action: BillAction) => {
    if (action === "mark" || action === "mark-more") {
      params.onOpenMark(item);
      return;
    }
    if (action === "edit") {
      params.onOpenEdit(item.bill, item.paidAmount);
      return;
    }
    if (action === "view-transactions") {
      const txId = resolveFirstPaidTransactionId(item);
      if (txId) router.push(`/giao-dich/${txId}`);
      return;
    }
    if (action === "skip") {
      skip(item);
      return;
    }
    const task =
      action === "unmark"
        ? executeUnmarkAllPaid(service, item).then(() =>
            billMarkToastMessage({ kind: "unmarked" }),
          )
        : executeUnskipBill(service, item).then(() =>
            billMarkToastMessage({ kind: "unskipped" }),
          );
    void task
      .then((message) =>
        invalidateJarQueries(qc).then(() =>
          showToast({ message, tone: "success" }),
        ),
      )
      .catch(onError);
  };
}
