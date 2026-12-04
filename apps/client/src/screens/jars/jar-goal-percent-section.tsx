import { Input } from "@jars/ui/components";
import type { GoalPlanEvaluation } from "./jar-goal-logic";
import { GoalEvaluationCard } from "./jar-goal-parts";

/** Phần nhập và đánh giá riêng cho cách tách theo phần trăm mỗi lần nạp. */
export function JarGoalPercentSection({
  parentName,
  avgParentFeed,
  customPctText,
  evaluation,
  isEdit,
  months,
  onChangeCustomPctText,
  onPickTerm,
  onApplyFixInit,
}: {
  parentName: string;
  avgParentFeed: number;
  customPctText: string;
  evaluation: GoalPlanEvaluation;
  isEdit: boolean;
  months: number | null;
  onChangeCustomPctText: (value: string) => void;
  onPickTerm: (months: number) => void;
  onApplyFixInit: (amount: number, months: number) => void;
}) {
  return (
    <>
      <Input
        label="Tỉ lệ tách tuỳ chỉnh (% · để trống = dùng gợi ý)"
        value={customPctText}
        onChangeText={onChangeCustomPctText}
        placeholder={
          evaluation.kind !== "active"
            ? ""
            : String(evaluation.suggestedBps / 100).replace(".", ",")
        }
        keyboardType="decimal-pad"
      />
      <GoalEvaluationCard
        parentName={parentName}
        avgParentFeed={avgParentFeed}
        evaluation={evaluation}
        isEdit={isEdit}
        months={months}
        onPickTerm={onPickTerm}
        onApplyFixInit={onApplyFixInit}
      />
    </>
  );
}
