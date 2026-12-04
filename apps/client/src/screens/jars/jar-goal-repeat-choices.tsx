import { Input, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { GOAL_REPEAT_COPY, type RepeatChoice } from "./jar-goal-repeat-logic";
import { JarGoalRepeatOptionList } from "./jar-goal-repeat-option-list";

/** Các chip chọn chu kỳ lặp + ô nhập số tháng tuỳ chỉnh + dòng xem trước. */
type JarGoalRepeatChoicesProps = {
  choice: RepeatChoice;
  customMonths: string;
  previewLine: string | null;
  onChangeChoice: (next: RepeatChoice) => void;
  onChangeCustomMonths: (value: string) => void;
};

export function JarGoalRepeatChoices({
  choice,
  customMonths,
  previewLine,
  onChangeChoice,
  onChangeCustomMonths,
}: JarGoalRepeatChoicesProps) {
  const { palette } = useJarsUi();
  return (
    <View style={{ gap: 8 }}>
      <UiText size={13} weight={700} color="tx2">
        {GOAL_REPEAT_COPY.cycleLabel}
      </UiText>
      <JarGoalRepeatOptionList
        choice={choice}
        onChangeChoice={onChangeChoice}
      />

      {choice === "custom" ? (
        <Input
          label={GOAL_REPEAT_COPY.customLabel}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder={GOAL_REPEAT_COPY.customPlaceholder}
          value={customMonths}
          onChangeText={(text) => onChangeCustomMonths(text.replace(/\D/g, ""))}
        />
      ) : null}

      {previewLine ? (
        <View
          style={{
            padding: 10,
            borderRadius: 12,
            backgroundColor: palette.s2,
          }}
        >
          <UiText size={13} weight={700} color="tx2">
            {previewLine}
          </UiText>
        </View>
      ) : null}
    </View>
  );
}
