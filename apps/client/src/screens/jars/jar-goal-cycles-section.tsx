import { type JarDetail, nowIso, toVnIso } from "@jars/core";
import { View } from "react-native";
import { buildGoalCyclesListRows } from "./jar-goal-cycle-actions-logic";
import { JarGoalCycleList } from "./jar-goal-cycle-list";
import { goalCycleDetailDisplay } from "./jar-goal-cycle-logic";
import { JarGoalOverdueBlock } from "./jar-goal-overdue-block";
import { useGoalCycleMutations } from "./use-goal-cycle-mutations";

/** Khối Kỳ quá hạn + Các kỳ trong chi tiết mục tiêu (`V2HuMucTieuKy`). */
export function JarGoalCyclesSection({
  d,
  onRecordSpend,
  onChangeFeed,
}: {
  d: JarDetail;
  onRecordSpend: () => void;
  onChangeFeed: () => void;
}) {
  const mutations = useGoalCycleMutations(d.id);
  const cycles = d.progress?.cycles;
  if (d.kind !== "goal" || !d.progress || !cycles) return null;

  const today = toVnIso(nowIso()).slice(0, 10);
  const detail = goalCycleDetailDisplay({
    cycles,
    target: d.progress.target,
    balance: d.balance,
    feedMonthly: d.feedMonthly ?? null,
    today,
  });
  const rows = buildGoalCyclesListRows({
    cycles,
    detail,
    target: d.progress.target,
    deadline: d.deadline,
    renewMonths: d.renewMonths ?? null,
  });
  const showCyclesCard =
    d.renewMonths != null || rows.length > 1 || detail.skipped.length > 0;

  return (
    <View style={{ gap: 12 }}>
      <JarGoalOverdueBlock
        detail={detail}
        isRecurring={d.renewMonths != null}
        onRecordSpend={onRecordSpend}
        onSkipCycle={mutations.skipOne}
        onSkipAllOverdue={() => mutations.skipAll(detail.overdue)}
        onChangeFeed={onChangeFeed}
      />
      {showCyclesCard ? (
        <JarGoalCycleList rows={rows} onUnskip={mutations.unskipOne} />
      ) : null}
    </View>
  );
}
