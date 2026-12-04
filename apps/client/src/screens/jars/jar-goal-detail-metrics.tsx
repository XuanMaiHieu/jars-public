import { useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { GoalCycleDetailDisplay } from "./jar-goal-cycle-logic";
import { JarSummaryTile } from "./jar-summary-tile";

type Props = {
  detail: GoalCycleDetailDisplay;
  pct: number;
  doneBar: boolean;
  color: string;
};

export function GoalDetailMetrics({ detail, pct, doneBar, color }: Props) {
  const { palette } = useJarsUi();
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <JarSummaryTile
          compact
          label={detail.balanceLabel}
          value={detail.balance}
        />
        <JarSummaryTile
          compact
          label={detail.spentThisCycleLabel}
          value={detail.spentThisCycle}
        />
        <JarSummaryTile
          compact
          label={detail.missingLabel}
          value={detail.missing}
          tone={detail.missingWarn ? "warn" : "tx"}
        />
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
            width: `${pct}%`,
            borderRadius: 999,
            backgroundColor: doneBar ? palette.ok : color,
          }}
        />
      </View>
    </>
  );
}
