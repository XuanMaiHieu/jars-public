import type { JarBillItemView } from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillMarkBody } from "./jar-bill-mark-body";
import { billMarkPanelTitle } from "./jar-bill-mark-logic";
import { BILL_SECTION_LABELS } from "./jar-bills-summary-logic";

/** Khung đánh dấu đã chi inline bên dưới bảng trên desktop. */
type JarBillMarkPanelProps = {
  item: JarBillItemView;
  jarName: string;
  currentMonth: string;
  initialMonth?: string | undefined;
  onClose: () => void;
};

export function JarBillMarkPanel({
  item,
  jarName,
  currentMonth,
  initialMonth,
  onClose,
}: JarBillMarkPanelProps) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        padding: 18,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.acc,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <UiText size={16} weight={700}>
          {billMarkPanelTitle(item.bill.name, item.bill.amount)}
        </UiText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={BILL_SECTION_LABELS.closePanel}
          onPress={onClose}
        >
          <UiIcon name="close" size={20} color="tx3" />
        </Pressable>
      </View>
      <JarBillMarkBody
        item={item}
        jarName={jarName}
        currentMonth={currentMonth}
        initialMonth={initialMonth}
        onDone={onClose}
      />
    </View>
  );
}
