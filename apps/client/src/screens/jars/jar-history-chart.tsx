import type { JarDetail } from "@jars/core";
import { LineChart, UiText, useJarsUi } from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { resolveJarVisual, vnd } from "./jar-shared";

export function JarHistoryChart({
  d,
  compact = false,
}: {
  d: JarDetail;
  compact?: boolean;
}) {
  const { palette } = useJarsUi();
  const visual = resolveJarVisual(d, palette.acc);
  const items = compact ? d.history.slice(-6) : d.history;
  const [selectedIdx, setSelectedIdx] = useState(Math.max(0, items.length - 1));
  const safeIdx = Math.min(selectedIdx, Math.max(0, items.length - 1));
  const picked = items[safeIdx];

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
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 6,
        }}
      >
        <UiText size={15} weight={700}>
          Số dư theo thời gian
        </UiText>
        <UiText size={12} weight={700} color="tx3">
          {picked
            ? `T${Number(picked.month.slice(5, 7))}/${picked.month.slice(2, 4)}: ${vnd(picked.balance)}`
            : ""}
        </UiText>
      </View>

      <LineChart
        height={compact ? 120 : 150}
        selectedIndex={safeIdx}
        onSelect={setSelectedIdx}
        xLabels={items.map((h, i) =>
          i % (compact ? 1 : 2) === 0 || i === items.length - 1
            ? `T${Number(h.month.slice(5, 7))}`
            : null,
        )}
        columnLabels={items.map(
          (h) => `Tháng ${Number(h.month.slice(5, 7))}: ${vnd(h.balance)}`,
        )}
        series={[
          {
            values: items.map((h) => Math.max(0, h.balance)),
            color: visual.color,
            area: true,
          },
        ]}
      />
    </View>
  );
}
