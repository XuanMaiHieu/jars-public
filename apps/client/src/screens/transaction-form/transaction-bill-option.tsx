import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { tint } from "../jars/jar-shared";
import type { BillSubTone } from "./transaction-bill-display";
import type { TransactionBillOption } from "./transaction-bill-logic";

function toneToColor(tone: BillSubTone): "ok" | "warn" | "tx2" | "tx3" {
  if (tone === "ok") return "ok";
  if (tone === "warn") return "warn";
  return tone === "normal" ? "tx2" : "tx3";
}

function SuggestBadge() {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 999,
        backgroundColor: tint(palette.acc, 0.18),
      }}
    >
      <UiText size={11} weight={700} color="acc">
        Gợi ý
      </UiText>
    </View>
  );
}

/** Một dòng chọn khoản cố định trong sheet Mobile. */
export function TransactionBillOptionRow({
  option,
  showSuggestBadge,
  onPick,
}: {
  option: TransactionBillOption;
  showSuggestBadge?: boolean | undefined;
  onPick: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{
        selected: option.isSelected,
        checked: option.isSelected,
      }}
      onPress={onPick}
      style={{
        minHeight: 52,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: option.isSelected ? palette.acc : palette.bd,
        backgroundColor: option.isSelected ? palette.s2 : "transparent",
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <UiIcon
        name={
          option.isSelected ? "radio_button_checked" : "radio_button_unchecked"
        }
        size={20}
        color={option.isSelected ? "acc" : "tx3"}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <UiText
            size={14}
            weight={700}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {option.name}
          </UiText>
          {showSuggestBadge ? <SuggestBadge /> : null}
        </View>
        <UiText
          size={12}
          weight={600}
          color={toneToColor(option.subTone)}
          numberOfLines={1}
        >
          {option.subText}
        </UiText>
      </View>
      <UiText size={14} weight={700} color={option.isDone ? "tx2" : "tx"}>
        {option.amountText}
      </UiText>
    </Pressable>
  );
}
