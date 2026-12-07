import type { Category } from "@jars/core";
import { Input } from "@jars/ui/components";
import type { Dispatch, SetStateAction } from "react";
import { BillMonthPicker } from "./bill-month-picker";
import { JarBillAmountFields } from "./jar-bill-amount-fields";
import { JarBillCategoryField } from "./jar-bill-category-field";
import { BILL_FORM_COPY, type BillFormState } from "./jar-bill-form-logic";
import { JarBillFormMessages } from "./jar-bill-form-messages";

/** Các ô nhập liệu của form khoản cố định. */
type JarBillFormFieldsProps = {
  form: BillFormState;
  setForm: Dispatch<SetStateAction<BillFormState>>;
  minEndMonth: string;
  dueDayHint: string;
  expenseCategories: readonly Category[];
  amountWarning: string | null;
  error: string | null;
};

export function JarBillFormFields({
  form,
  setForm,
  minEndMonth,
  dueDayHint,
  expenseCategories,
  amountWarning,
  error,
}: JarBillFormFieldsProps) {
  return (
    <>
      <Input
        label={BILL_FORM_COPY.nameLabel}
        placeholder={BILL_FORM_COPY.namePlaceholder}
        value={form.name}
        onChangeText={(name) => setForm((s) => ({ ...s, name }))}
        maxLength={40}
      />
      <JarBillAmountFields
        form={form}
        setForm={setForm}
        dueDayHint={dueDayHint}
      />
      <JarBillCategoryField
        categoryId={form.categoryId}
        expenseCategories={expenseCategories}
        onChange={(categoryId) => setForm((s) => ({ ...s, categoryId }))}
      />
      <BillMonthPicker
        value={form.endMonth}
        minMonth={minEndMonth}
        onChange={(endMonth) => setForm((s) => ({ ...s, endMonth }))}
      />
      <JarBillFormMessages amountWarning={amountWarning} error={error} />
    </>
  );
}
