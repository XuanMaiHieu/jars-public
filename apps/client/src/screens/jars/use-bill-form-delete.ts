import type { JarBill } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { userMessage } from "../../data/errors";
import { useDeleteJarBill } from "../../data/jar-plan-queries";
import { billDeleteDialogCopy } from "./jar-bill-form-logic";

type Params = {
  bill: JarBill | undefined;
  setDeleteOpen: (open: boolean) => void;
  setError: (message: string | null) => void;
  onClose: () => void;
};

export function useBillFormDelete(p: Params) {
  const { showToast } = useToast();
  const deleteBill = useDeleteJarBill();
  const confirmDelete = () => {
    if (!p.bill) return;
    const copy = billDeleteDialogCopy(p.bill.name);
    deleteBill.mutate(p.bill.id, {
      onSuccess: () => {
        p.setDeleteOpen(false);
        showToast({ message: copy.deletedToast, tone: "success" });
        p.onClose();
      },
      onError: (e) => {
        p.setDeleteOpen(false);
        p.setError(userMessage(e));
      },
    });
  };
  return { confirmDelete, pending: deleteBill.isPending };
}
