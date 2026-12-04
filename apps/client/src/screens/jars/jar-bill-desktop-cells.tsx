import type { JarBillItemView } from "@jars/core";
import { Pressable, type UiColor, UiText } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillPrimaryAction } from "./jar-bill-primary-action";
import type { BillAction, BillStatusDisplay } from "./jar-bill-status-logic";
import { vnd } from "./jar-shared";

type Props = {
  item: JarBillItemView;
  display: BillStatusDisplay;
  statusColor: UiColor;
  open: boolean;
  onToggleExpand: () => void;
  onAction: (action: BillAction) => void;
};

export function JarBillDesktopCells({
  item,
  display,
  statusColor,
  open,
  onToggleExpand,
  onAction,
}: Props) {
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.bill.name}
        accessibilityState={{ expanded: open }}
        onPress={onToggleExpand}
        style={{ flex: 1.2, minWidth: 0 }}
      >
        <UiText size={14} weight={700} numberOfLines={1}>
          {item.bill.name}
        </UiText>
      </Pressable>
      <UiText size={14} weight={700} align="right" style={{ width: 88 }}>
        {vnd(item.bill.amount)}
      </UiText>
      <UiText size={13} weight={700} color="tx3" style={{ width: 38 }}>
        {String(item.bill.dueDay)}
      </UiText>
      <UiText size={13} weight={700} color={statusColor} style={{ flex: 1.8 }}>
        {display.label}
      </UiText>
      <View style={{ width: 120, alignItems: "flex-end" }}>
        <JarBillPrimaryAction
          action={display.actions[0]}
          billName={item.bill.name}
          onAction={onAction}
        />
      </View>
    </>
  );
}
