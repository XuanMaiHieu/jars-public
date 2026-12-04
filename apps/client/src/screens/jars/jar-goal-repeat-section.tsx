import { useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { JarGoalRepeatChoices } from "./jar-goal-repeat-choices";
import { JarGoalRepeatHeader } from "./jar-goal-repeat-header";
import type { RepeatChoice } from "./jar-goal-repeat-logic";
import { JarGoalRepeatResetWarning } from "./jar-goal-repeat-reset-warning";

/** Khối công tắc "Lặp lại", chọn chu kỳ và xem trước/cảnh báo trong form mục tiêu. */
type JarGoalRepeatSectionProps = {
  choice: RepeatChoice;
  customMonths: string;
  previewLine: string | null;
  resetWarning: string | null;
  onChangeChoice: (next: RepeatChoice) => void;
  onChangeCustomMonths: (value: string) => void;
};

export function JarGoalRepeatSection({
  choice,
  customMonths,
  previewLine,
  resetWarning,
  onChangeChoice,
  onChangeCustomMonths,
}: JarGoalRepeatSectionProps) {
  const { palette } = useJarsUi();
  const repeatOn = choice !== "none";

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          padding: 14,
          borderRadius: 18,
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
          gap: 12,
        }}
      >
        <JarGoalRepeatHeader
          repeatOn={repeatOn}
          onToggle={() => onChangeChoice(repeatOn ? "none" : "yearly")}
        />
        {repeatOn ? (
          <JarGoalRepeatChoices
            choice={choice}
            customMonths={customMonths}
            previewLine={previewLine}
            onChangeChoice={onChangeChoice}
            onChangeCustomMonths={onChangeCustomMonths}
          />
        ) : null}
      </View>

      {resetWarning ? (
        <JarGoalRepeatResetWarning message={resetWarning} />
      ) : null}
    </View>
  );
}
