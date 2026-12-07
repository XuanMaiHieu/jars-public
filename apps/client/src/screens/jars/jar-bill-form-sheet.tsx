import type { Category, JarBill } from "@jars/core";
import { ResponsiveSheet, ScrollColumn } from "@jars/ui/components";
import { JarBillDeleteDialog } from "./jar-bill-delete-dialog";
import { JarBillFormFields } from "./jar-bill-form-fields";
import { JarBillFormFooter } from "./jar-bill-form-footer";
import { useBillFormSheet } from "./use-bill-form-sheet";

/** Sheet thêm / sửa khoản cố định của hũ chi tiêu (`V2HuKhoanSheet`). */
type JarBillFormSheetProps = {
  visible: boolean;
  jarId: string;
  jarName: string;
  currentMonth: string;
  bill?: JarBill | undefined;
  paidAmount?: number | undefined;
  expenseCategories: readonly Category[];
  onClose: () => void;
};

export function JarBillFormSheet({
  visible,
  jarId,
  jarName,
  currentMonth,
  bill,
  paidAmount = 0,
  expenseCategories,
  onClose,
}: JarBillFormSheetProps) {
  const s = useBillFormSheet({
    visible,
    jarId,
    currentMonth,
    bill,
    paidAmount,
    onClose,
  });

  return (
    <>
      <ResponsiveSheet
        visible={visible}
        onClose={onClose}
        title={`${s.labels.title} · ${jarName}`}
        footer={<JarBillFormFooter state={s} />}
      >
        <ScrollColumn
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 12 }}
        >
          <JarBillFormFields
            form={s.form}
            setForm={s.setForm}
            minEndMonth={bill?.startMonth ?? currentMonth}
            dueDayHint={s.labels.dueDayHint}
            expenseCategories={expenseCategories}
            amountWarning={s.amountWarning}
            error={s.error}
          />
        </ScrollColumn>
      </ResponsiveSheet>

      <JarBillDeleteDialog bill={bill} state={s} />
    </>
  );
}
