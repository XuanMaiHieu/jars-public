import type { JarBillItemView } from "@jars/core";
import { type UiColor, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { BillStatusDisplay } from "./jar-bill-status-logic";
import { formatBillDueDayLabel } from "./jar-bills-summary-logic";
import { vnd } from "./jar-shared";

type Props = {
  item: JarBillItemView;
  display: BillStatusDisplay;
  statusColor: UiColor;
};

export function JarBillMobileSummary({ item, display, statusColor }: Props) {
  const { palette } = useJarsUi();
  return (
    <>
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 11,
          backgroundColor: palette.s2,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiIcon name={display.icon} size={19} color={statusColor} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={14} weight={700} numberOfLines={1}>
          {item.bill.name}
        </UiText>
        <UiText size={12} weight={700} color={statusColor}>
          {display.label}
        </UiText>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <UiText size={14} weight={700}>
          {vnd(item.bill.amount)}
        </UiText>
        <UiText size={11} weight={700} color="tx3">
          {formatBillDueDayLabel(item.bill.dueDay)}
        </UiText>
      </View>
    </>
  );
}
