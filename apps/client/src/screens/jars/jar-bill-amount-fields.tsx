import { Input, UiText } from "@jars/ui/components";
import { type Dispatch, type SetStateAction, useState } from "react";
import { View } from "react-native";
import { BillDueDayGrid, BillDueDayTrigger } from "./bill-due-day-picker";
import { BILL_FORM_COPY, type BillFormState } from "./jar-bill-form-logic";
import { displayVndInput, nextVndInputDigits } from "./jar-goal-form-logic";

type Props = {
  form: BillFormState;
  setForm: Dispatch<SetStateAction<BillFormState>>;
  dueDayHint: string;
};

export function JarBillAmountFields({ form, setForm, dueDayHint }: Props) {
  const [dayOpen, setDayOpen] = useState(false);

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
        <BillDueDayTrigger
          dueDay={form.dueDay}
          open={dayOpen}
          onToggle={() => setDayOpen((prev) => !prev)}
        />
      </View>
      {dayOpen ? (
        <BillDueDayGrid
          dueDay={form.dueDay}
          onSelect={(dueDay) => {
            setForm((s) => ({ ...s, dueDay }));
            setDayOpen(false);
          }}
        />
      ) : null}
      <UiText size={12} weight={600} color="tx3">
        {dueDayHint}
      </UiText>
    </>
  );
}
