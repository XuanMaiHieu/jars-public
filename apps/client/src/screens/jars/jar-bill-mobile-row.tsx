import type { JarBillItemView } from "@jars/core";
import { Pressable, type UiColor, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillActionPills } from "./jar-bill-action-pills";
import { JarBillMobileSummary } from "./jar-bill-mobile-summary";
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

/** Một hàng khoản cố định trên mobile: bấm mở rộng các nút hành động. */
type JarBillMobileRowProps = {
  item: JarBillItemView;
  open: boolean;
  onToggleExpand: () => void;
  onAction: (action: BillAction) => void;
};

export function JarBillMobileRow({
  item,
  open,
  onToggleExpand,
  onAction,
}: JarBillMobileRowProps) {
  const { palette } = useJarsUi();
  const display = billStatusDisplay(item);
  const statusColor = TONE_COLOR[display.tone];

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: palette.bd }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.bill.name} ${display.label}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggleExpand}
        style={{
          minHeight: 56,
          paddingVertical: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <JarBillMobileSummary
          item={item}
          display={display}
          statusColor={statusColor}
        />
      </Pressable>
      {open ? (
        <JarBillActionPills
          billName={item.bill.name}
          actions={display.actions}
          highlightFirst
          paddingLeft={44}
          onPress={onAction}
        />
      ) : null}
    </View>
  );
}
