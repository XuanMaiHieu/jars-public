import { UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { formatOverdueCycleCardTitle } from "./jar-goal-cycle-actions-logic";
import {
  GOAL_ACTION_LABELS,
  type GoalCycleDetailDisplay,
} from "./jar-goal-cycle-logic";
import { GoalCycleSmallPill } from "./jar-goal-cycle-pill";

type Props = {
  item: GoalCycleDetailDisplay["overdue"][number];
  isRecurring: boolean;
  onRecordSpend: () => void;
  onSkipCycle: (cycleIndex: number, label: string) => void;
};

export function JarGoalOverdueCard({
  item,
  isRecurring,
  onRecordSpend,
  onSkipCycle,
}: Props) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        padding: 12,
        borderRadius: 14,
        backgroundColor: palette.s2,
        gap: 8,
      }}
    >
      <UiText size={14} weight={700}>
        {formatOverdueCycleCardTitle(item)}
      </UiText>
      <View style={{ flexDirection: "row", gap: 6 }}>
        <GoalCycleSmallPill
          label={GOAL_ACTION_LABELS["record-spend"]}
          accent
          onPress={onRecordSpend}
        />
        {isRecurring ? (
          <GoalCycleSmallPill
            label={GOAL_ACTION_LABELS["skip-cycle"]}
            onPress={() => onSkipCycle(item.index, item.label)}
          />
        ) : null}
      </View>
    </View>
  );
}
