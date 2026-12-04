import type { JarBillItemView } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { userMessage } from "../../data/errors";
import { useSkipBill } from "../../data/jar-plan-queries";
import { billMarkToastMessage } from "./jar-bill-mark-flow-logic";

type Params = {
  item: JarBillItemView;
  selectedMonth: string;
  onDone: () => void;
};

export function useBillSkipMonth(p: Params) {
  const { showToast } = useToast();
  const skipBill = useSkipBill();
  const skipMonth = () => {
    skipBill.mutate(
      { billId: p.item.bill.id, month: p.selectedMonth },
      {
        onSuccess: () => {
          showToast({
            message: billMarkToastMessage({
              kind: "skipped",
              billName: p.item.bill.name,
              month: p.selectedMonth,
            }),
            tone: "success",
          });
          p.onDone();
        },
        onError: (e) => showToast({ message: userMessage(e), tone: "error" }),
      },
    );
  };
  return { skipMonth, skipPending: skipBill.isPending };
}
