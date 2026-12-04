import type { JarBill } from "@jars/core";
import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { vnd } from "./jar-shared";

/** Danh sách chọn khoản cố định khác trong banner gợi ý sau khi lưu chi. */
export function BillSuggestionOtherList({
  bills,
  busy,
  onPick,
}: {
  bills: readonly JarBill[];
  busy: boolean;
  onPick: (bill: JarBill) => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View style={{ gap: 6 }}>
      {bills.map((b) => (
        <Pressable
          key={b.id}
          accessibilityRole="button"
          disabled={busy}
          onPress={() => onPick(b)}
          style={{
            minHeight: 40,
            paddingHorizontal: 12,
            borderRadius: 12,
            backgroundColor: palette.s2,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <UiText size={13} weight={700}>
            {b.name}
          </UiText>
          <UiText size={13} weight={700} color="tx2">
            {vnd(b.amount)}
          </UiText>
        </Pressable>
      ))}
    </View>
  );
}
