import type { JarBillItemView } from "@jars/core";
import { UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillDesktopTable } from "./jar-bill-desktop-table";
import { JarBillMobileList } from "./jar-bill-mobile-list";
import type { BillAction } from "./jar-bill-status-logic";
import { JarBillsHeader } from "./jar-bills-header";
import { BILL_SECTION_LABELS } from "./jar-bills-summary-logic";

type Props = {
  desktop: boolean;
  currentMonth: string;
  items: readonly JarBillItemView[];
  expandedId: string | null;
  reservedLine?: string | undefined;
  availableLine?: string | undefined;
  onAdd: () => void;
  onToggleExpand: (id: string) => void;
  onAction: (item: JarBillItemView, action: BillAction) => void;
};

export function JarBillsCurrentCard(p: Props) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        padding: 14,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 8,
      }}
    >
      <JarBillsHeader
        currentMonth={p.currentMonth}
        desktop={p.desktop}
        onAdd={p.onAdd}
      />
      {p.items.length === 0 ? (
        <UiText size={13} color="tx3">
          {BILL_SECTION_LABELS.emptyMonth}
        </UiText>
      ) : p.desktop ? (
        <JarBillDesktopTable
          items={p.items}
          expandedId={p.expandedId}
          onToggleExpand={p.onToggleExpand}
          onAction={p.onAction}
        />
      ) : (
        <JarBillMobileList
          items={p.items}
          expandedId={p.expandedId}
          reservedLine={p.reservedLine}
          availableLine={p.availableLine}
          onToggleExpand={p.onToggleExpand}
          onAction={p.onAction}
        />
      )}
    </View>
  );
}
