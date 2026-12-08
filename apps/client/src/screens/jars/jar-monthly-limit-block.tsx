import type { JarMonthlyLimitView } from "@jars/core";
import { UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { buildMonthlyLimitDisplay } from "./jar-monthly-limit-logic";

/** Khối Giới hạn chi tháng (tách hairline) bên trong `JarSummaryCard`. */
export function JarMonthlyLimitBlock({
  status,
}: {
  status: JarMonthlyLimitView | null | undefined;
}) {
  const { palette } = useJarsUi();
  if (!status) return null;
  const d = buildMonthlyLimitDisplay(status);
  const barColor = d.barTone === "warn" ? palette.warn : palette.ok;

  return (
    <View
      style={{
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        gap: 6,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 6,
        }}
      >
        <UiText size={13} weight={700} color="tx2">
          {d.title}
        </UiText>
        <UiText size={13} weight={700} color={d.rightTone}>
          {d.rightText}
        </UiText>
      </View>
      <View
        style={{
          height: 8,
          borderRadius: 999,
          backgroundColor: palette.s3,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: 8,
            width: `${d.barPct}%`,
            borderRadius: 999,
            backgroundColor: barColor,
          }}
        />
      </View>
      <UiText size={12} weight={600} color="tx3">
        {d.metaLine}
      </UiText>
      {d.overpayNote ? (
        <UiText size={11} weight={600} color="tx3">
          {d.overpayNote}
        </UiText>
      ) : null}
      {d.tightBalanceNote ? (
        <UiText size={11} weight={600} color="warn">
          {d.tightBalanceNote}
        </UiText>
      ) : null}
    </View>
  );
}
