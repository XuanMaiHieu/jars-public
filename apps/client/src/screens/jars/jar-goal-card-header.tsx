import { UiIcon, UiText } from "@jars/ui/components";
import { View } from "react-native";
import type { GoalCardModel } from "./goal-card-logic";

export function GoalSubCardHeader({ goal }: { goal: GoalCardModel }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 6,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          flexShrink: 1,
          minWidth: 0,
        }}
      >
        <UiText
          size={13}
          weight={700}
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {goal.name}
        </UiText>
        {goal.isRecurring ? (
          <UiIcon name="autorenew" size={15} color="tx3" />
        ) : null}
      </View>
      <UiText size={13} weight={700}>
        {`${goal.balanceText} `}
        <UiText
          size={12}
          weight={700}
          color="tx3"
        >{`/ ${goal.targetText}`}</UiText>
      </UiText>
    </View>
  );
}
