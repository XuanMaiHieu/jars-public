import { UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { JarGoalCatchUpWarning } from "./jar-goal-catchup-warning";
import {
  GOAL_ACTION_LABELS,
  type GoalCycleDetailDisplay,
} from "./jar-goal-cycle-logic";
import { GoalCycleSmallPill } from "./jar-goal-cycle-pill";
import { JarGoalOverdueCard } from "./jar-goal-overdue-card";

/** Khối cảnh báo kỳ quá hạn chưa chi và cảnh báo không kịp hạn. */
type JarGoalOverdueBlockProps = {
  detail: GoalCycleDetailDisplay;
  isRecurring: boolean;
  onRecordSpend: () => void;
  onSkipCycle: (cycleIndex: number, label: string) => void;
  onSkipAllOverdue: () => void;
  onChangeFeed: () => void;
};

export function JarGoalOverdueBlock(p: JarGoalOverdueBlockProps) {
  const { palette } = useJarsUi();
  if (p.detail.overdue.length === 0 && !p.detail.cannotCatchUp) return null;
  return (
    <View
      style={{
        padding: 14,
        borderRadius: 20,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.warn,
        gap: 10,
      }}
    >
      {p.detail.overdueHeading ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <UiIcon name="schedule" size={20} color="warn" />
          <UiText size={15} weight={700}>
            {p.detail.overdueHeading}
          </UiText>
        </View>
      ) : null}

      {p.detail.overdue.map((item) => (
        <JarGoalOverdueCard
          key={`overdue:${item.index}`}
          item={item}
          isRecurring={p.isRecurring}
          onRecordSpend={p.onRecordSpend}
          onSkipCycle={p.onSkipCycle}
        />
      ))}
      {p.detail.skipAllOverdue && p.isRecurring ? (
        <GoalCycleSmallPill
          label={GOAL_ACTION_LABELS["skip-all-overdue"]}
          onPress={p.onSkipAllOverdue}
        />
      ) : null}

      {p.detail.cannotCatchUp ? (
        <JarGoalCatchUpWarning
          message={p.detail.cannotCatchUp}
          onChangeFeed={p.onChangeFeed}
        />
      ) : null}
    </View>
  );
}
