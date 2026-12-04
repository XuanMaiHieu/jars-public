import type { JarBill } from "@jars/core";
import { useEffect, useState } from "react";
import { type BillFormState, billFormInitial } from "./jar-bill-form-logic";

export function useBillFormState(visible: boolean, bill: JarBill | undefined) {
  const [form, setForm] = useState<BillFormState>(() => billFormInitial(bill));
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setForm(billFormInitial(bill));
    setError(null);
    setDeleteOpen(false);
  }, [visible, bill]);
  return { form, setForm, error, setError, deleteOpen, setDeleteOpen };
}
