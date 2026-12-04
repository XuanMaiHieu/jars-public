import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import {
  BILL_SECTION_LABELS,
  formatBillsSectionTitle,
} from "./jar-bills-summary-logic";

/** Tiêu đề khối Khoản cố định + nút thêm khoản. */
export function JarBillsHeader({
  currentMonth,
  desktop,
  onAdd,
}: {
  currentMonth: string;
  desktop: boolean;
  onAdd: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <UiText size={15} weight={700}>
        {formatBillsSectionTitle(currentMonth)}
      </UiText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={BILL_SECTION_LABELS.addAria}
        onPress={onAdd}
        style={{
          height: 36,
          paddingHorizontal: 12,
          borderRadius: 12,
          backgroundColor: palette.s2,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
        }}
      >
        <UiIcon name="add" size={18} color="acc" />
        <UiText size={13} weight={700} color="acc">
          {desktop
            ? BILL_SECTION_LABELS.addDesktop
            : BILL_SECTION_LABELS.addMobile}
        </UiText>
      </Pressable>
    </View>
  );
}
