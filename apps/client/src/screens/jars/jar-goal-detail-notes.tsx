import { UiText } from "@jars/ui/components";
import { View } from "react-native";
import type { GoalCycleDetailDisplay } from "./jar-goal-cycle-logic";

type FeedInfo = NonNullable<
  ReturnType<typeof import("./jar-goal-cycle-logic").goalDetailFeedDisplay>
>;
type Props = { detail: GoalCycleDetailDisplay; feedInfo: FeedInfo | null };

export function GoalDetailNotes({ detail, feedInfo }: Props) {
  return (
    <View style={{ gap: 4 }}>
      <UiText size={12} weight={700} color="tx2">
        {detail.needLine}
      </UiText>
      {detail.excessNote ? (
        <UiText size={12} weight={600} color="tx3">
          {detail.excessNote}
        </UiText>
      ) : null}
      {feedInfo ? (
        <UiText
          size={12}
          weight={feedInfo.emphasize ? 700 : 600}
          color={feedInfo.tone === "warn" ? "warn" : "tx3"}
        >
          {feedInfo.text}
        </UiText>
      ) : null}
    </View>
  );
}
