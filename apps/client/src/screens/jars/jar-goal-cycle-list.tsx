import { UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { GoalCycleListRow } from "./jar-goal-cycle-actions-logic";
import { GOAL_DETAIL_LABELS } from "./jar-goal-cycle-logic";
import { JarGoalCycleRow } from "./jar-goal-cycle-row";

/** Thẻ danh sách "Các kỳ" (kỳ sau, kỳ hiện tại, kỳ trước). */
export function JarGoalCycleList({
  rows,
  onUnskip,
}: {
  rows: readonly GoalCycleListRow[];
  onUnskip: (cycleIndex: number, label: string) => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        padding: 14,
        borderRadius: 20,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 4,
      }}
    >
      <UiText size={15} weight={700} style={{ paddingBottom: 6 }}>
        {GOAL_DETAIL_LABELS.cyclesHeading}
      </UiText>
      {rows.map((row) => (
        <JarGoalCycleRow key={row.key} row={row} onUnskip={onUnskip} />
      ))}
    </View>
  );
}
