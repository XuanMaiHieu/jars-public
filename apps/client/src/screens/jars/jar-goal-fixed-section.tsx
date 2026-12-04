import { Input, Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { FixedGoalEvaluationCard } from "./jar-goal-fixed-evaluation-card";
import type { FixedGoalPlanEvaluation } from "./jar-goal-fixed-logic";
import { displayVndInput, nextVndInputDigits } from "./jar-goal-form-logic";
import { vnd } from "./jar-shared";

const QUICK_AMOUNTS = [1_000_000, 1_500_000, 2_000_000] as const;

/** Phần nhập và đánh giá riêng cho cách tách số cố định/tháng. */
export function JarGoalFixedSection({
  parentName,
  avgParentFeed,
  monthlyDigits,
  monthlyFeed,
  evaluation,
  onChangeMonthlyDigits,
}: {
  parentName: string;
  avgParentFeed: number;
  monthlyDigits: string;
  monthlyFeed: number;
  evaluation: FixedGoalPlanEvaluation;
  onChangeMonthlyDigits: (value: string) => void;
}) {
  const { palette } = useJarsUi();
  const choices =
    evaluation.kind !== "active"
      ? []
      : [
          { key: "suggestion", value: evaluation.suggestedMonthly },
          ...QUICK_AMOUNTS.map((value) => ({ key: String(value), value })),
        ];
  return (
    <>
      <View style={{ gap: 8 }}>
        <Input
          label="Mỗi tháng tách (₫)"
          value={displayVndInput(monthlyDigits)}
          onChangeText={(text) =>
            onChangeMonthlyDigits(
              nextVndInputDigits(displayVndInput(monthlyDigits), text),
            )
          }
          keyboardType="number-pad"
          inputMode="numeric"
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {choices.map(({ key, value }, index) => (
            <Pressable
              key={key}
              onPress={() => onChangeMonthlyDigits(String(value))}
              style={{
                paddingHorizontal: 12,
                height: 34,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: value === monthlyFeed ? palette.acc : palette.bd,
                justifyContent: "center",
                backgroundColor:
                  value === monthlyFeed ? palette.s3 : "transparent",
              }}
            >
              <UiText
                size={12}
                weight={700}
                color={value === monthlyFeed ? "acc" : "tx2"}
              >
                {index === 0
                  ? `Gợi ý ${vnd(value)}`
                  : index === 1
                    ? "1tr"
                    : index === 2
                      ? "1,5tr"
                      : "2tr"}
              </UiText>
            </Pressable>
          ))}
        </View>
      </View>
      <FixedGoalEvaluationCard
        parentName={parentName}
        avgParentFeed={avgParentFeed}
        monthlyFeed={monthlyFeed}
        evaluation={evaluation}
      />
    </>
  );
}
