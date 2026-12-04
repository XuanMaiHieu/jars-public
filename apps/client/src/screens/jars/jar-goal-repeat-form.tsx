import { JarGoalRepeatSection } from "./jar-goal-repeat-section";
import type { useGoalForm } from "./use-goal-form";

export function JarGoalRepeatForm({
  form,
}: {
  form: ReturnType<typeof useGoalForm>;
}) {
  return (
    <JarGoalRepeatSection
      choice={form.repeatChoiceState}
      customMonths={form.customRepeatMonths}
      previewLine={form.repeatState.previewLine}
      resetWarning={form.repeatState.resetWarning}
      onChangeChoice={form.setRepeatChoiceState}
      onChangeCustomMonths={form.setCustomRepeatMonths}
    />
  );
}
