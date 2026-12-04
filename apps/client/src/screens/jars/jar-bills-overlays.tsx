import type { Category, JarBill, JarBillItemView, JarDetail } from "@jars/core";
import { JarBillFormSheet } from "./jar-bill-form-sheet";
import { JarBillMarkPanel } from "./jar-bill-mark-panel";
import { JarBillMarkSheet } from "./jar-bill-mark-sheet";

export type BillFormTarget =
  | { mode: "create" }
  | { mode: "edit"; bill: JarBill; paidAmount: number }
  | null;
export type BillMarkTarget = {
  item: JarBillItemView;
  initialMonth?: string | undefined;
} | null;

type Props = {
  mode: "panel" | "sheets";
  d: JarDetail;
  desktop: boolean;
  currentMonth: string;
  formTarget: BillFormTarget;
  markTarget: BillMarkTarget;
  expenseCategories: readonly Category[];
  onCloseForm: () => void;
  onCloseMark: () => void;
};

export function JarBillsOverlays(p: Props) {
  if (p.mode === "panel") {
    return p.desktop && p.markTarget ? (
      <JarBillMarkPanel
        item={p.markTarget.item}
        jarName={p.d.name}
        currentMonth={p.currentMonth}
        initialMonth={p.markTarget.initialMonth}
        onClose={p.onCloseMark}
      />
    ) : null;
  }
  return (
    <>
      <JarBillFormSheet
        visible={p.formTarget !== null}
        jarId={p.d.id}
        jarName={p.d.name}
        currentMonth={p.currentMonth}
        bill={p.formTarget?.mode === "edit" ? p.formTarget.bill : undefined}
        paidAmount={p.formTarget?.mode === "edit" ? p.formTarget.paidAmount : 0}
        expenseCategories={p.expenseCategories}
        onClose={p.onCloseForm}
      />
      {!p.desktop ? (
        <JarBillMarkSheet
          visible={p.markTarget !== null}
          item={p.markTarget?.item ?? null}
          jarName={p.d.name}
          currentMonth={p.currentMonth}
          initialMonth={p.markTarget?.initialMonth}
          onClose={p.onCloseMark}
        />
      ) : null}
    </>
  );
}
