import type { JarDetail } from "@jars/core";
import { UiText } from "@jars/ui/components";
import { View } from "react-native";
import { GoalDetailActionsGrid } from "./jar-goal-detail-actions";
import { GoalDetailMetrics } from "./jar-goal-detail-metrics";
import { GoalDetailNotes } from "./jar-goal-detail-notes";
import { useGoalDetailSummaryView } from "./use-goal-detail-summary-view";

/** Khối tóm tắt 3 số, thanh tiến độ và nút [Ghi khoản chi] / [Dùng tạm] của mục tiêu. */
type GoalDetailSummaryCardProps = {
  d: JarDetail;
  onRecordSpend: () => void;
  onTransfer: () => void;
  onEdit: () => void;
  onCloseGoal: () => void;
};

export function GoalDetailSummaryCard(p: GoalDetailSummaryCardProps) {
  const view = useGoalDetailSummaryView(p.d);
  if (!view) return null;

  return (
    <View
      style={{
        padding: 16,
        borderRadius: 22,
        backgroundColor: view.palette.s1,
        borderWidth: 1,
        borderColor: view.palette.bd,
        gap: 12,
      }}
    >
      <UiText size={13} weight={700} color="tx2">
        {view.detail.currentLine}
      </UiText>
      <GoalDetailMetrics
        detail={view.detail}
        pct={view.pct}
        doneBar={view.doneBar}
        color={view.visual.color}
      />
      <GoalDetailNotes detail={view.detail} feedInfo={view.feedInfo} />
      <GoalDetailActionsGrid
        onRecordSpend={p.onRecordSpend}
        onTransfer={p.onTransfer}
        onEdit={p.onEdit}
        onCloseGoal={p.onCloseGoal}
      />
    </View>
  );
}
