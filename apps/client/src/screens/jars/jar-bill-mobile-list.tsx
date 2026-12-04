import type { JarBillItemView } from "@jars/core";
import { UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillMobileRow } from "./jar-bill-mobile-row";
import type { BillAction } from "./jar-bill-status-logic";

/** Danh sách khoản cố định trên mobile: bấm hàng hiện nút hành động theo trạng thái. */
export function JarBillMobileList({
  items,
  expandedId,
  reservedLine,
  availableLine,
  onToggleExpand,
  onAction,
}: {
  items: readonly JarBillItemView[];
  expandedId: string | null;
  reservedLine?: string | undefined;
  availableLine?: string | undefined;
  onToggleExpand: (billId: string) => void;
  onAction: (item: JarBillItemView, action: BillAction) => void;
}) {
  const { palette } = useJarsUi();

  return (
    <View>
      {items.map((item) => (
        <JarBillMobileRow
          key={`${item.bill.id}:${item.month}`}
          item={item}
          open={expandedId === item.bill.id}
          onToggleExpand={() => onToggleExpand(item.bill.id)}
          onAction={(act) => onAction(item, act)}
        />
      ))}
      {reservedLine && availableLine ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: palette.bd,
            paddingTop: 10,
            flexDirection: "row",
            justifyContent: "space-between",
          }}
        >
          <UiText size={13} weight={700} color="tx2">
            {reservedLine}
          </UiText>
          <UiText size={13} weight={700} color="tx2">
            {availableLine}
          </UiText>
        </View>
      ) : null}
    </View>
  );
}
