import type { BillCandidateView } from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { billCandidateRowDisplay } from "./jar-bill-mark-logic";

/** Một dòng ứng viên giao dịch chi trong sheet đánh dấu khoản cố định. */
type JarBillCandidateRowProps = {
  candidate: BillCandidateView;
  billId: string;
  selected: boolean;
  onPress: () => void;
};

export function JarBillCandidateRow({
  candidate,
  billId,
  selected,
  onPress,
}: JarBillCandidateRowProps) {
  const { palette } = useJarsUi();
  const row = billCandidateRowDisplay(candidate, billId);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      style={{
        minHeight: 58,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: selected ? palette.acc : palette.bd,
        backgroundColor: selected ? palette.s2 : "transparent",
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <UiIcon
        name={selected ? "radio_button_checked" : "radio_button_unchecked"}
        size={20}
        color={selected ? "acc" : "tx3"}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={14} weight={700} numberOfLines={1}>
          {row.title}
        </UiText>
        <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
          {row.subtitle}
        </UiText>
        {row.linkedWarning ? (
          <UiText size={12} weight={700} color="warn">
            {row.linkedWarning}
          </UiText>
        ) : null}
      </View>
      <UiText size={14} weight={700}>
        {row.amountText}
      </UiText>
    </Pressable>
  );
}
