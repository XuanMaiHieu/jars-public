import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import {
  GOAL_REPEAT_COPY,
  REPEAT_OPTIONS,
  type RepeatChoice,
} from "./jar-goal-repeat-logic";

type Props = {
  choice: RepeatChoice;
  onChangeChoice: (next: RepeatChoice) => void;
};

export function JarGoalRepeatOptionList({ choice, onChangeChoice }: Props) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={GOAL_REPEAT_COPY.cycleLabel}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
    >
      {REPEAT_OPTIONS.map((opt) => {
        const selected = choice === opt.choice;
        return (
          <Pressable
            key={opt.choice}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            onPress={() => onChangeChoice(opt.choice)}
            style={{
              height: 38,
              paddingHorizontal: 13,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: selected ? palette.acc : palette.bd,
              backgroundColor: selected ? palette.s3 : "transparent",
              justifyContent: "center",
            }}
          >
            <UiText size={13} weight={700} color={selected ? "acc" : "tx2"}>
              {opt.label}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}
