import type { JarView } from "@jars/core";
import {
  CategoryIcon,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import type { GoalPlanEvaluation } from "./jar-goal-logic";
import { OverdueGoalNotice } from "./jar-goal-overdue-notice";
import {
  formatMonthYear,
  mixHex,
  resolveJarVisual,
  tint,
  vnd,
} from "./jar-shared";

/** Khối chọn hũ mẹ khi tạo mục tiêu mới. */
export function GoalParentPickerSection({
  eligibleParents,
  selectedParent,
  onSelectParent,
}: {
  eligibleParents: readonly JarView[];
  selectedParent: JarView | null;
  onSelectParent: (parentId: string) => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View style={{ gap: 8 }}>
      <UiText size={13} weight={700} color="tx2">
        Tách từ hũ
      </UiText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {eligibleParents.map((p) => {
          const on = selectedParent?.id === p.id;
          const pv = resolveJarVisual(p, palette.acc);
          return (
            <Pressable
              key={p.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              onPress={() => onSelectParent(p.id)}
              style={{
                flexGrow: 1,
                flexBasis: 160,
                minHeight: 60,
                borderRadius: 16,
                borderWidth: on ? 2 : 1,
                borderColor: on ? palette.acc : palette.bd,
                backgroundColor: on
                  ? mixHex(palette.acc, palette.s2, 0.08)
                  : palette.s2,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 10,
                paddingVertical: 8,
              }}
            >
              <CategoryIcon icon={pv.icon} color={pv.color} size="sm" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <UiText size={14} weight={700} numberOfLines={1}>
                  {p.name}
                </UiText>
                <UiText size={11} weight={700} color="tx3">
                  {`có ${vnd(p.balance)}`}
                </UiText>
              </View>
            </Pressable>
          );
        })}
      </View>
      <UiText size={10} color="tx3">
        Mục tiêu chỉ tách từ Hưởng thụ, Quà & Lễ, Sức khỏe, Thiết yếu hoặc Tăng
        trưởng.
      </UiText>
    </View>
  );
}

/** Hộp hiển thị tỉ lệ tách, cảnh báo 50% và gợi ý lùi hạn / chuyển trước. */
export function GoalEvaluationCard({
  parentName,
  avgParentFeed,
  evaluation,
  isEdit,
  months,
  onPickTerm,
  onApplyFixInit,
}: {
  parentName: string;
  avgParentFeed: number;
  evaluation: GoalPlanEvaluation;
  isEdit: boolean;
  months: number | null;
  onPickTerm: (months: number) => void;
  onApplyFixInit: (amount: number, months: number) => void;
}) {
  const { palette } = useJarsUi();
  if (evaluation.kind === "overdue") {
    return <OverdueGoalNotice message={evaluation.overdueLine} />;
  }
  if (evaluation.kind === "reached") {
    return <OverdueGoalNotice message="Đã đạt đủ mục tiêu." />;
  }
  const warnTone = evaluation.level === "warn" || evaluation.level === "over";

  return (
    <View
      style={{
        padding: 14,
        borderRadius: 18,
        backgroundColor: warnTone
          ? mixHex(palette.warn, palette.s2, 0.08)
          : palette.s2,
        borderWidth: 1,
        borderColor: warnTone ? tint(palette.warn, 0.4) : palette.bd,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <View style={{ flex: 1 }}>
          <UiText
            size={12}
            weight={700}
            color="tx3"
            uppercase
            letterSpacing={0.5}
          >
            {`Mỗi lần ${parentName} được nạp, tách`}
          </UiText>
          <UiText
            size={30}
            lineHeight={36}
            weight={700}
            color={warnTone ? "warn" : "tx"}
          >
            {evaluation.pctText}
          </UiText>
        </View>
        <UiIcon
          name={warnTone ? "info" : "check_circle"}
          size={24}
          color={warnTone ? "warn" : "ok"}
        />
      </View>

      <UiText size={14} weight={700}>
        {evaluation.needLine}
      </UiText>
      <UiText size={13} color="tx2">
        {evaluation.keepLine}
      </UiText>

      {warnTone &&
      (evaluation.fixTermMonths !== null ||
        evaluation.fixInitAmount !== null) ? (
        <View style={{ gap: 6 }}>
          {evaluation.fixTermMonths !== null &&
          evaluation.fixTermDate !== null ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onPickTerm(evaluation.fixTermMonths ?? 12)}
              style={{
                minHeight: 44,
                borderRadius: 12,
                backgroundColor: palette.s3,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 12,
              }}
            >
              <UiIcon name="event_repeat" size={18} color="acc" />
              <UiText size={13} weight={700} style={{ flex: 1 }}>
                {`Lùi hạn tới ${formatMonthYear(evaluation.fixTermDate)} (${evaluation.fixTermMonths} tháng) → ≈ ${evaluation.fixTermPct}%`}
              </UiText>
            </Pressable>
          ) : null}
          {!isEdit && evaluation.fixInitAmount !== null ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                onApplyFixInit(
                  evaluation.fixInitAmount ?? 0,
                  Math.max(9, months ?? 0),
                )
              }
              style={{
                minHeight: 44,
                borderRadius: 12,
                backgroundColor: palette.s3,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 12,
              }}
            >
              <UiIcon name="swap_horiz" size={18} color="acc" />
              <UiText size={13} weight={700} style={{ flex: 1 }}>
                {`Chuyển trước ${vnd(evaluation.fixInitAmount)} + hạn ${Math.max(9, months ?? 0)} tháng → ≈ ${evaluation.fixInitPct}%`}
              </UiText>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <UiText size={11} color="tx3">
        {`Tính theo mức nạp TB ${vnd(avgParentFeed)}/tháng. Đạt đủ thì tự dừng, tỉ lệ quay về hũ mẹ.`}
      </UiText>
    </View>
  );
}
