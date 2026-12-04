import { useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { GoalCardModel } from "./goal-card-logic";

type Props = { goal: GoalCardModel; color: string };

export function GoalSubCardProgress({ goal, color }: Props) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        height: 5,
        borderRadius: 999,
        backgroundColor: palette.s3,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height: 5,
          width: `${goal.pct}%`,
          borderRadius: 999,
          backgroundColor: goal.reached ? palette.ok : color,
        }}
      />
    </View>
  );
}
