import type { JarView } from "@jars/core";
import { useEffect, useRef, useState } from "react";
import { type RepeatChoice, repeatChoice } from "./jar-goal-repeat-logic";
import { computeGoalRepeatState } from "./jar-goal-submit-logic";

/** State "Lặp lại" trong form mục tiêu (tách khỏi `use-goal-form.ts`). */
export function useGoalRepeatState(params: {
  isEdit: boolean;
  existing: JarView | undefined;
  initialDeadlineIso: string;
  deadlineIso: string;
  targetVal: number;
}) {
  const { existing } = params;
  const [repeatChoiceState, setRepeatChoiceState] = useState<RepeatChoice>(() =>
    repeatChoice(existing?.renewMonths ?? null),
  );
  const [customRepeatMonths, setCustomRepeatMonths] = useState(() =>
    existing?.renewMonths != null &&
    repeatChoice(existing.renewMonths) === "custom"
      ? String(existing.renewMonths)
      : "",
  );
  const hydratedId = useRef<string | null>(existing?.id ?? null);

  useEffect(() => {
    if (!existing || hydratedId.current === existing.id) return;
    hydratedId.current = existing.id;
    const nextChoice = repeatChoice(existing.renewMonths ?? null);
    setRepeatChoiceState(nextChoice);
    setCustomRepeatMonths(
      existing.renewMonths != null && nextChoice === "custom"
        ? String(existing.renewMonths)
        : "",
    );
  }, [existing]);

  const repeatState = computeGoalRepeatState({
    isEdit: params.isEdit,
    existing,
    initialDeadlineIso: params.initialDeadlineIso,
    deadlineIso: params.deadlineIso,
    targetVal: params.targetVal,
    repeatChoice: repeatChoiceState,
    customMonths: customRepeatMonths,
  });

  return {
    repeatChoiceState,
    setRepeatChoiceState,
    customRepeatMonths,
    setCustomRepeatMonths,
    repeatState,
  };
}
