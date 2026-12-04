import { type UiColor, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type {
  GoalCycleListRow,
  GoalCycleListTone,
} from "./jar-goal-cycle-actions-logic";
import { GOAL_ACTION_LABELS } from "./jar-goal-cycle-logic";
import { GoalCycleSmallPill } from "./jar-goal-cycle-pill";

const TONE_COLOR: Record<GoalCycleListTone, UiColor> = {
  ok: "ok",
  warn: "warn",
  muted: "tx3",
  normal: "tx2",
};

/** Một dòng kỳ trong danh sách "Các kỳ" của mục tiêu. */
export function JarGoalCycleRow({
  row,
  onUnskip,
}: {
  row: GoalCycleListRow;
  onUnskip: (cycleIndex: number, label: string) => void;
}) {
  const { palette } = useJarsUi();
  const toneColor = TONE_COLOR[row.tone];
  return (
    <View
      style={{
        minHeight: 52,
        paddingVertical: 6,
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <UiIcon name={row.icon} size={20} color={toneColor} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={14} weight={700}>
          {row.label}
        </UiText>
        <UiText size={12} weight={700} color={toneColor}>
          {row.status}
        </UiText>
      </View>
      {row.canUnskip ? (
        <GoalCycleSmallPill
          label={GOAL_ACTION_LABELS["unskip-cycle"]}
          accent
          onPress={() => onUnskip(row.index, row.label)}
        />
      ) : null}
    </View>
  );
}
