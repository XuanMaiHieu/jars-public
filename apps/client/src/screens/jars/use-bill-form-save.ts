import type { JarBill } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { userMessage } from "../../data/errors";
import {
  useCreateJarBill,
  useUpdateJarBill,
} from "../../data/jar-plan-queries";
import {
  BILL_FORM_COPY,
  type BillFormState,
  validateBillForm,
} from "./jar-bill-form-logic";

type Params = {
  form: BillFormState;
  jarId: string;
  currentMonth: string;
  bill: JarBill | undefined;
  setError: (message: string | null) => void;
  onClose: () => void;
};

export function useBillFormSave(p: Params) {
  const { showToast } = useToast();
  const createBill = useCreateJarBill();
  const updateBill = useUpdateJarBill();
  const submit = () => {
    p.setError(null);
    const res = validateBillForm(p.form, {
      jarId: p.jarId,
      startMonth: p.bill?.startMonth ?? p.currentMonth,
      ...(p.bill ? { original: p.bill } : {}),
    });
    if (!res.ok) return p.setError(res.error);
    const onError = (e: unknown) => p.setError(userMessage(e));
    if ("jarId" in res.input) {
      createBill.mutate(res.input, {
        onSuccess: () => {
          showToast({ message: BILL_FORM_COPY.createdToast, tone: "success" });
          p.onClose();
        },
        onError,
      });
      return;
    }
    if (!p.bill) return;
    updateBill.mutate(
      { id: p.bill.id, patch: res.input },
      {
        onSuccess: () => {
          showToast({ message: BILL_FORM_COPY.savedToast, tone: "success" });
          p.onClose();
        },
        onError,
      },
    );
  };
  return { submit, pending: createBill.isPending || updateBill.isPending };
}
