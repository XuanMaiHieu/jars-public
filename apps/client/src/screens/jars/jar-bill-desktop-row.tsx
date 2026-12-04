import type { JarBillItemView } from "@jars/core";
import { type UiColor, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillActionPills } from "./jar-bill-action-pills";
import { JarBillDesktopCells } from "./jar-bill-desktop-cells";
import {
  type BillAction,
  type BillTone,
  billStatusDisplay,
} from "./jar-bill-status-logic";

const TONE_COLOR: Record<BillTone, UiColor> = {
  ok: "ok",
  warn: "warn",
  muted: "tx3",
  normal: "tx2",
};

/** Một hàng trong bảng khoản cố định desktop (`V2DesktopHuKhoan`). */
type JarBillDesktopRowProps = {
  item: JarBillItemView;
  open: boolean;
  onToggleExpand: () => void;
  onAction: (action: BillAction) => void;
};

export function JarBillDesktopRow({
  item,
  open,
  onToggleExpand,
  onAction,
}: JarBillDesktopRowProps) {
  const { palette } = useJarsUi();
  const display = billStatusDisplay(item);

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: palette.bd }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minHeight: 50,
          paddingVertical: 6,
        }}
      >
        <JarBillDesktopCells
          item={item}
          display={display}
          statusColor={TONE_COLOR[display.tone]}
          open={open}
          onToggleExpand={onToggleExpand}
          onAction={onAction}
        />
      </View>

      {open ? (
        <JarBillActionPills
          billName={item.bill.name}
          actions={display.actions.slice(1)}
          onPress={onAction}
        />
      ) : null}
    </View>
  );
}
