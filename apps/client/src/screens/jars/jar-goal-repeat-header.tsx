import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { GOAL_REPEAT_COPY } from "./jar-goal-repeat-logic";

/** Dòng tiêu đề + công tắc bật/tắt Lặp lại trong form mục tiêu. */
export function JarGoalRepeatHeader({
  repeatOn,
  onToggle,
}: {
  repeatOn: boolean;
  onToggle: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <UiIcon name="autorenew" size={22} color="acc" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={15} weight={700}>
          {GOAL_REPEAT_COPY.title}
        </UiText>
        <UiText size={12} weight={600} color="tx3">
          {GOAL_REPEAT_COPY.subtitle}
        </UiText>
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={GOAL_REPEAT_COPY.title}
        accessibilityState={{ checked: repeatOn }}
        onPress={onToggle}
        style={{
          width: 52,
          height: 32,
          borderRadius: 999,
          padding: 3,
          backgroundColor: repeatOn ? palette.acc : palette.s3,
          justifyContent: "center",
          alignItems: repeatOn ? "flex-end" : "flex-start",
        }}
      >
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 999,
            backgroundColor: repeatOn ? palette.accTx : palette.tx3,
          }}
        />
      </Pressable>
    </View>
  );
}
