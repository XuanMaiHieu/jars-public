import { View } from "react-native";
import { GoalActionPill } from "./jar-goal-action-pill";
import { GOAL_ACTION_LABELS, GOAL_DETAIL_LABELS } from "./jar-goal-cycle-logic";

/** Lưới 4 nút hành động trong thẻ tóm tắt chi tiết mục tiêu. */
export function GoalDetailActionsGrid({
  onRecordSpend,
  onTransfer,
  onEdit,
  onCloseGoal,
}: {
  onRecordSpend: () => void;
  onTransfer: () => void;
  onEdit: () => void;
  onCloseGoal: () => void;
}) {
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <GoalActionPill
          icon="receipt_long"
          label={GOAL_ACTION_LABELS["record-spend"]}
          onPress={onRecordSpend}
          flex
        />
        <GoalActionPill
          icon="swap_horiz"
          label={GOAL_DETAIL_LABELS.borrowTemp}
          onPress={onTransfer}
          flex
        />
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <GoalActionPill
          icon="edit"
          label={GOAL_DETAIL_LABELS.edit}
          onPress={onEdit}
          flex
        />
        <GoalActionPill
          icon="archive"
          label={GOAL_ACTION_LABELS.close}
          onPress={onCloseGoal}
          flex
        />
      </View>
    </>
  );
}
