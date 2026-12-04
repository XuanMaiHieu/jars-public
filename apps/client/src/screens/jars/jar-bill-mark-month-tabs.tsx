import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { BILL_MARK_COPY } from "./jar-bill-mark-logic";

/** Thanh chọn tháng (tháng hiện tại / tháng trước đánh dấu muộn). */
type JarBillMarkMonthTabsProps = {
  months: readonly { month: string; label: string }[];
  selectedMonth: string;
  onSelect: (month: string) => void;
};

export function JarBillMarkMonthTabs({
  months,
  selectedMonth,
  onSelect,
}: JarBillMarkMonthTabsProps) {
  const { palette } = useJarsUi();
  if (months.length === 0) return null;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={BILL_MARK_COPY.monthGroupLabel}
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 14,
        backgroundColor: palette.s2,
        borderWidth: 1,
        borderColor: palette.bd,
      }}
    >
      {months.map((m) => {
        const on = selectedMonth === m.month;
        return (
          <Pressable
            key={m.month}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => onSelect(m.month)}
            style={{
              flex: 1,
              height: 40,
              borderRadius: 10,
              backgroundColor: on ? palette.s3 : "transparent",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiText size={14} weight={700} color={on ? "tx" : "tx2"}>
              {m.label}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}
