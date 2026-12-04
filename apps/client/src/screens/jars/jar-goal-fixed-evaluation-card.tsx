import { UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { FixedGoalPlanEvaluation } from "./jar-goal-fixed-logic";
import { OverdueGoalNotice } from "./jar-goal-overdue-notice";
import { formatMonthYear, mixHex, vnd } from "./jar-shared";

export function FixedGoalEvaluationCard({
  parentName,
  avgParentFeed,
  monthlyFeed,
  evaluation,
}: {
  parentName: string;
  avgParentFeed: number;
  monthlyFeed: number;
  evaluation: FixedGoalPlanEvaluation;
}) {
  const { palette } = useJarsUi();
  if (evaluation.kind === "overdue") {
    return <OverdueGoalNotice message={evaluation.warning} />;
  }
  if (evaluation.kind === "reached") {
    return <OverdueGoalNotice message="Đã đạt đủ mục tiêu." />;
  }
  const warn = evaluation.warning !== null;
  const finish = formatMonthYear(evaluation.finishMonth);
  const deadlineText = evaluation.missesDeadline
    ? `Không kịp hạn — cần ≥ ${vnd(evaluation.suggestedMonthly)}/tháng`
    : `Đủ sau ~${evaluation.monthsToFinish} tháng (${finish})${evaluation.monthsEarly > 0 ? `, sớm hơn hạn ${evaluation.monthsEarly} tháng` : ""}`;
  return (
    <View
      style={{
        padding: 14,
        borderRadius: 18,
        backgroundColor: palette.s2,
        borderWidth: 1,
        borderColor: warn ? palette.warn : palette.bd,
        gap: 10,
      }}
    >
      <UiText size={12} weight={700} color="tx3" uppercase letterSpacing={0.5}>
        {`Mỗi tháng ${parentName} tách`}
      </UiText>
      <UiText
        size={30}
        lineHeight={36}
        weight={700}
        color={warn ? "warn" : "tx"}
      >
        {`${vnd(monthlyFeed)} ₫`}
      </UiText>
      <UiText size={14} weight={700}>
        {evaluation.overAverage
          ? `Thực nhận ~${vnd(evaluation.effectiveMonthly)}/tháng · ${deadlineText}`
          : deadlineText}
      </UiText>
      <UiText size={13} color="tx2">
        {`${parentName} còn ~${vnd(evaluation.keepPerMonth)}/tháng để chi như thường. Đủ rồi thì tự dừng.`}
      </UiText>
      {evaluation.warning ? (
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            padding: 10,
            borderRadius: 12,
            backgroundColor: mixHex(palette.warn, palette.s3, 0.12),
          }}
        >
          <UiIcon name="warning" size={18} color="warn" />
          <UiText size={13} weight={700} color="warn" style={{ flex: 1 }}>
            {evaluation.warning}
          </UiText>
        </View>
      ) : null}
      <UiText size={11} color="tx3">
        {`Tính theo mức nạp TB của ${parentName}: ${vnd(avgParentFeed)}/tháng. Còn cần được tính sau phần chuyển trước.`}
      </UiText>
    </View>
  );
}
