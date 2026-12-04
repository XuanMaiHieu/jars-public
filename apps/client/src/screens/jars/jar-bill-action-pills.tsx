import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { BILL_ACTION_LABELS, type BillAction } from "./jar-bill-status-logic";

/** Dải nút hành động theo trạng thái khoản cố định (dùng chung bảng desktop & list mobile). */
type JarBillActionPillsProps = {
  billName: string;
  actions: readonly BillAction[];
  highlightFirst?: boolean | undefined;
  paddingLeft?: number | undefined;
  onPress: (action: BillAction) => void;
};

export function JarBillActionPills({
  billName,
  actions,
  highlightFirst = false,
  paddingLeft = 0,
  onPress,
}: JarBillActionPillsProps) {
  const { palette } = useJarsUi();
  if (actions.length === 0) return null;

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        paddingBottom: 10,
        paddingLeft,
      }}
    >
      {actions.map((act, idx) => (
        <Pressable
          key={act}
          accessibilityRole="button"
          accessibilityLabel={`${BILL_ACTION_LABELS[act]} ${billName}`}
          onPress={() => onPress(act)}
          style={{
            minHeight: 34,
            paddingHorizontal: 10,
            borderRadius: 10,
            backgroundColor: palette.s2,
            justifyContent: "center",
          }}
        >
          <UiText
            size={12}
            weight={700}
            color={highlightFirst && idx === 0 ? "acc" : "tx2"}
          >
            {BILL_ACTION_LABELS[act]}
          </UiText>
        </Pressable>
      ))}
    </View>
  );
}
