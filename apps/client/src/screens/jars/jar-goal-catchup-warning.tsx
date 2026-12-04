import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { GOAL_ACTION_LABELS } from "./jar-goal-cycle-logic";

/** Hộp cảnh báo mức nạp hiện tại không kịp hạn mục tiêu. */
export function JarGoalCatchUpWarning({
  message,
  onChangeFeed,
}: {
  message: string;
  onChangeFeed: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        padding: 12,
        borderRadius: 12,
        backgroundColor: palette.s3,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <UiIcon name="warning" size={18} color="warn" />
        <UiText size={13} weight={700} color="warn" style={{ flex: 1 }}>
          {message}
        </UiText>
      </View>
      <Pressable accessibilityRole="button" onPress={onChangeFeed}>
        <UiText size={13} weight={700} color="acc">
          {GOAL_ACTION_LABELS["change-feed"]}
        </UiText>
      </Pressable>
    </View>
  );
}
