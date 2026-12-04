import { type JarBill, parseVndInput } from "@jars/core";
import { billAmountChangeWarning, billFormLabels } from "./jar-bill-form-logic";
import { useBillFormDelete } from "./use-bill-form-delete";
import { useBillFormSave } from "./use-bill-form-save";
import { useBillFormState } from "./use-bill-form-state";

/** State, validate và ghi dữ liệu cho sheet thêm/sửa/xoá khoản cố định. */
export function useBillFormSheet(params: {
  visible: boolean;
  jarId: string;
  currentMonth: string;
  bill?: JarBill | undefined;
  paidAmount: number;
  onClose: () => void;
}) {
  const { visible, jarId, currentMonth, bill, paidAmount, onClose } = params;
  const { form, setForm, error, setError, deleteOpen, setDeleteOpen } =
    useBillFormState(visible, bill);

  const isEdit = bill !== undefined;
  const parsedAmount = parseVndInput(form.amount) ?? 0;
  const amountWarning =
    isEdit && parsedAmount > 0
      ? billAmountChangeWarning(bill, paidAmount, parsedAmount, currentMonth)
      : null;

  const save = useBillFormSave({
    form,
    jarId,
    currentMonth,
    bill,
    setError,
    onClose,
  });
  const deletion = useBillFormDelete({
    bill,
    setDeleteOpen,
    setError,
    onClose,
  });

  return {
    form,
    setForm,
    error,
    deleteOpen,
    setDeleteOpen,
    isEdit,
    labels: billFormLabels(isEdit),
    amountWarning,
    busy: save.pending || deletion.pending,
    deletePending: deletion.pending,
    submit: save.submit,
    confirmDelete: deletion.confirmDelete,
  };
}
