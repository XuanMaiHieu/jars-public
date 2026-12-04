import { Pressable, type UiColor, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { GoalCardModel, GoalCardTone } from "./goal-card-logic";
import { GoalSubCardActionsRow } from "./jar-goal-card-actions-row";
import { GoalSubCardInfo } from "./jar-goal-card-info";
import type { GoalCycleAction } from "./jar-goal-cycle-logic";

const TONE_COLOR: Record<GoalCardTone, UiColor> = {
  ok: "ok",
  warn: "warn",
  muted: "tx3",
  normal: "tx2",
};

/** Thân thẻ mục tiêu con: tiêu đề + icon lặp, thanh tiến độ, trạng thái 6 bậc và nút hành động. */
export function GoalSubCardBody({
  goal,
  onPress,
  onAction,
}: {
  goal: GoalCardModel;
  onPress: () => void;
  onAction?:
    | ((goal: GoalCardModel, action: GoalCycleAction) => void)
    | undefined;
}) {
  const { palette } = useJarsUi();

  return (
    <View
      style={{
        marginHorizontal: 10,
        marginBottom: 10,
        borderRadius: 14,
        backgroundColor: palette.s2,
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={goal.ariaLabel}
        onPress={onPress}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          padding: 10,
          paddingHorizontal: 12,
          backgroundColor: pressed ? palette.s3 : "transparent",
        })}
      >
        <GoalSubCardInfo goal={goal} statusColor={TONE_COLOR[goal.tone]} />
      </Pressable>
      {onAction ? (
        <GoalSubCardActionsRow goal={goal} onAction={onAction} />
      ) : null}
    </View>
  );
}
