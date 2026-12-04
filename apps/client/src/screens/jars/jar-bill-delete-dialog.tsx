import type { JarBill } from "@jars/core";
import { Dialog } from "@jars/ui/components";
import { billDeleteDialogCopy } from "./jar-bill-form-logic";
import type { useBillFormSheet } from "./use-bill-form-sheet";

type State = ReturnType<typeof useBillFormSheet>;

export function JarBillDeleteDialog({
  bill,
  state,
}: {
  bill: JarBill | undefined;
  state: State;
}) {
  if (!bill) return null;
  const copy = billDeleteDialogCopy(bill.name);
  return (
    <Dialog
      visible={state.deleteOpen}
      variant="danger"
      title={copy.title}
      description={copy.description}
      confirmLabel={copy.confirmLabel}
      loading={state.deletePending}
      onCancel={() => state.setDeleteOpen(false)}
      onConfirm={state.confirmDelete}
    />
  );
}
