import type { JarBillItemView } from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { billStatusDisplay } from "./jar-bill-status-logic";

/** Thẻ khoản cố định tháng trước chưa đánh dấu (không giữ tiền, chỉ đánh dấu muộn). */
export function JarBillPreviousCard({
  item,
  onMark,
}: {
  item: JarBillItemView;
  onMark: () => void;
}) {
  const { palette } = useJarsUi();
  const display = billStatusDisplay(item);
  return (
    <View
      style={{
        padding: 12,
        borderRadius: 18,
        backgroundColor: palette.s2,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <UiIcon name="history" size={20} color="tx3" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={13} weight={700}>
          {display.previousMonthLine ?? item.bill.name}
        </UiText>
        {display.previousMonthNote ? (
          <UiText size={12} weight={600} color="tx3">
            {display.previousMonthNote}
          </UiText>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${display.previousMonthAction ?? ""} ${item.bill.name}`}
        onPress={onMark}
        style={{
          minHeight: 36,
          paddingHorizontal: 12,
          borderRadius: 12,
          backgroundColor: palette.s1,
          justifyContent: "center",
        }}
      >
        <UiText size={12} weight={700} color="acc">
          {display.previousMonthAction ?? ""}
        </UiText>
      </Pressable>
    </View>
  );
}
