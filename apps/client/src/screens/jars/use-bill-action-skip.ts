import type { JarBillItemView } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { userMessage } from "../../data/errors";
import { useSkipBill } from "../../data/jar-plan-queries";
import { billMarkToastMessage } from "./jar-bill-mark-flow-logic";

export function useBillActionSkip() {
  const { showToast } = useToast();
  const skipBill = useSkipBill();
  return (item: JarBillItemView) => {
    skipBill.mutate(
      { billId: item.bill.id, month: item.month },
      {
        onSuccess: () =>
          showToast({
            message: billMarkToastMessage({
              kind: "skipped",
              billName: item.bill.name,
              month: item.month,
            }),
            tone: "success",
          }),
        onError: (e) => showToast({ message: userMessage(e), tone: "error" }),
      },
    );
  };
}
