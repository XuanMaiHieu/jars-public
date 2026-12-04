import type { JarBillItemView } from "@jars/core";
import { ResponsiveSheet, ScrollColumn } from "@jars/ui/components";
import { JarBillMarkBody } from "./jar-bill-mark-body";
import { billMarkSheetTitle } from "./jar-bill-mark-logic";

/** Sheet đánh dấu đã chi cho một khoản cố định trên mobile. */
export function JarBillMarkSheet({
  visible,
  item,
  jarName,
  currentMonth,
  initialMonth,
  onClose,
}: {
  visible: boolean;
  item: JarBillItemView | null;
  jarName: string;
  currentMonth: string;
  initialMonth?: string | undefined;
  onClose: () => void;
}) {
  if (!item) return null;

  return (
    <ResponsiveSheet
      visible={visible}
      onClose={onClose}
      title={billMarkSheetTitle(item.bill.name, item.bill.amount)}
    >
      <ScrollColumn contentContainerStyle={{ padding: 16, paddingTop: 8 }}>
        <JarBillMarkBody
          item={item}
          jarName={jarName}
          currentMonth={currentMonth}
          initialMonth={initialMonth}
          onDone={onClose}
        />
      </ScrollColumn>
    </ResponsiveSheet>
  );
}
