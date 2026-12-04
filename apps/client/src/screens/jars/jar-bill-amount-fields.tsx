import { Input, UiText } from "@jars/ui/components";
import type { Dispatch, SetStateAction } from "react";
import { View } from "react-native";
import { BILL_FORM_COPY, type BillFormState } from "./jar-bill-form-logic";
import { displayVndInput, nextVndInputDigits } from "./jar-goal-form-logic";

type Props = {
  form: BillFormState;
  setForm: Dispatch<SetStateAction<BillFormState>>;
  dueDayHint: string;
};

export function JarBillAmountFields({ form, setForm, dueDayHint }: Props) {
  return (
    <>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Input
          label={BILL_FORM_COPY.amountLabel}
          keyboardType="number-pad"
          inputMode="numeric"
          value={displayVndInput(form.amount)}
          onChangeText={(text) =>
            setForm((s) => ({
              ...s,
              amount: nextVndInputDigits(displayVndInput(s.amount), text),
            }))
          }
          containerStyle={{ flex: 1.4 }}
        />
        <Input
          label={BILL_FORM_COPY.dueDayLabel}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder={BILL_FORM_COPY.dueDayPlaceholder}
          value={form.dueDay}
          onChangeText={(dueDay) =>
            setForm((s) => ({ ...s, dueDay: dueDay.replace(/\D/g, "") }))
          }
          containerStyle={{ flex: 1 }}
        />
      </View>
      <UiText size={12} weight={600} color="tx3">
        {dueDayHint}
      </UiText>
    </>
  );
}
