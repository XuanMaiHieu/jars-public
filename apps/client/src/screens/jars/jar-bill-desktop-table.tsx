import type { JarBillItemView } from "@jars/core";
import { UiText } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillDesktopRow } from "./jar-bill-desktop-row";
import type { BillAction } from "./jar-bill-status-logic";
import { BILL_SECTION_LABELS } from "./jar-bills-summary-logic";

/** Bảng khoản cố định trên desktop (`V2DesktopHuKhoan`). */
export function JarBillDesktopTable({
  items,
  expandedId,
  onToggleExpand,
  onAction,
}: {
  items: readonly JarBillItemView[];
  expandedId: string | null;
  onToggleExpand: (billId: string) => void;
  onAction: (item: JarBillItemView, action: BillAction) => void;
}) {
  const h = BILL_SECTION_LABELS.tableHeaders;

  return (
    <View>
      <View style={{ flexDirection: "row", gap: 10, paddingVertical: 6 }}>
        <UiText size={12} weight={700} color="tx3" style={{ flex: 1.2 }}>
          {h.name}
        </UiText>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          align="right"
          style={{ width: 88 }}
        >
          {h.amount}
        </UiText>
        <UiText size={12} weight={700} color="tx3" style={{ width: 38 }}>
          {h.day}
        </UiText>
        <UiText size={12} weight={700} color="tx3" style={{ flex: 1.8 }}>
          {h.status}
        </UiText>
        <View style={{ width: 120 }} />
      </View>

      {items.map((item) => (
        <JarBillDesktopRow
          key={`${item.bill.id}:${item.month}`}
          item={item}
          open={expandedId === item.bill.id}
          onToggleExpand={() => onToggleExpand(item.bill.id)}
          onAction={(act) => onAction(item, act)}
        />
      ))}
    </View>
  );
}
