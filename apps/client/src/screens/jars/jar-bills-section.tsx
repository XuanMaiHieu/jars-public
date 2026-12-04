import type { Category, JarDetail } from "@jars/core";
import { View } from "react-native";
import { JarBillsCurrentCard } from "./jar-bills-current-card";
import { JarBillsSupplement } from "./jar-bills-supplement";
import { useJarBillsSection } from "./use-jar-bills-section";

/** Khối Khoản cố định trong chi tiết hũ chi tiêu (mobile + desktop). */
type JarBillsSectionProps = {
  d: JarDetail;
  expenseCategories: readonly Category[];
};

export function JarBillsSection({
  d,
  expenseCategories,
}: JarBillsSectionProps) {
  const s = useJarBillsSection(d);
  if (d.kind !== "spend" || d.status === "closed") return null;
  return (
    <View style={{ gap: 12 }}>
      <JarBillsCurrentCard
        desktop={s.desktop}
        currentMonth={s.currentMonth}
        items={s.summary?.currentItems ?? []}
        expandedId={s.expandedId}
        reservedLine={s.summary?.reservedLine}
        availableLine={s.summary?.availableLine}
        onAdd={s.add}
        onToggleExpand={s.toggleExpand}
        onAction={s.handleAction}
      />

      <JarBillsSupplement
        d={d}
        expenseCategories={expenseCategories}
        state={s}
      />
    </View>
  );
}
