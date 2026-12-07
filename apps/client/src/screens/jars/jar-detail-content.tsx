import {
  type Category,
  type JarDetail,
  type JarView,
  monthOf,
  nowIso,
} from "@jars/core";
import { ClosedGoalDetailCard } from "./closed-goal-detail-card";
import { ClosedGoalsSection } from "./closed-goals-section";
import { closedGoalsForParent } from "./closed-goals-section-logic";
import { JarBillsSection } from "./jar-bills-section";
import {
  JarCategoriesCard,
  JarChildGoalsSection,
  JarHistoryChart,
  JarLedgerSection,
  JarSummaryCard,
} from "./jar-detail-parts";
import { JarGoalCyclesSection } from "./jar-goal-cycles-section";
import { GoalDetailSummaryCard } from "./jar-goal-detail-summary";
import type { JarLedgerRow } from "./jars-logic";
import { useGrowthInvestDetail } from "./use-growth-invest-detail";
import { useJarDetailNav } from "./use-jar-detail-nav";

/** Thân danh sách thẻ dùng chung cho cả panel desktop và màn chi tiết mobile. */
type JarDetailContentProps = {
  d: JarDetail;
  jarsMap: ReadonlyMap<string, JarView>;
  closedGoals?: readonly JarView[] | undefined;
  month?: string | undefined;
  byId: ReadonlyMap<string, Category>;
  expenseCategories: readonly Category[];
  compactChart?: boolean | undefined;
  onSelectJar: (id: string) => void;
  onSelectLedgerRow: (row: JarLedgerRow) => void;
  onPickCategory: (cat: Category) => void;
  onCloseGoal: () => void;
  onDeleted?: (() => void) | undefined;
};

export function JarDetailContent({
  d,
  jarsMap,
  closedGoals = [],
  month = monthOf(nowIso()),
  byId,
  expenseCategories,
  compactChart = false,
  onSelectJar,
  onSelectLedgerRow,
  onPickCategory,
  onCloseGoal,
  onDeleted,
}: JarDetailContentProps) {
  const nav = useJarDetailNav(d);
  const { investSummary, investEntries } = useGrowthInvestDetail(
    d,
    jarsMap,
    month,
  );
  const isClosedGoal = d.kind === "goal" && d.status === "closed";
  const hasGoalCycles = d.kind === "goal" && Boolean(d.progress?.cycles);
  const parentName = d.parentId
    ? (jarsMap.get(d.parentId)?.name ?? null)
    : null;
  const childClosedGoals = closedGoalsForParent(closedGoals, d.id);

  if (isClosedGoal) {
    return (
      <>
        <ClosedGoalDetailCard
          d={d}
          parentName={parentName}
          onDeleted={onDeleted ?? (() => undefined)}
        />
        <JarLedgerSection
          d={d}
          allJarsById={jarsMap}
          onSelectRow={onSelectLedgerRow}
        />
      </>
    );
  }

  return (
    <>
      {hasGoalCycles ? (
        <GoalDetailSummaryCard
          d={d}
          onRecordSpend={nav.openSpendForm}
          onTransfer={nav.openTransfer}
          onEdit={nav.openEdit}
          onCloseGoal={onCloseGoal}
        />
      ) : (
        <JarSummaryCard
          d={d}
          investSummary={investSummary}
          onTransfer={nav.openTransfer}
          onAddGoal={nav.openAddGoal}
          onEdit={nav.openEdit}
          onCloseGoal={onCloseGoal}
        />
      )}
      <JarBillsSection d={d} expenseCategories={expenseCategories} />
      <JarGoalCyclesSection
        d={d}
        onRecordSpend={nav.openSpendForm}
        onChangeFeed={nav.openEdit}
      />
      <JarHistoryChart d={d} compact={compactChart} />
      <JarChildGoalsSection goals={d.children} onOpenGoal={onSelectJar} />
      <ClosedGoalsSection goals={childClosedGoals} onSelect={onSelectJar} />
      <JarLedgerSection
        d={d}
        allJarsById={jarsMap}
        investmentEntries={investEntries}
        onSelectRow={onSelectLedgerRow}
      />
      <JarCategoriesCard d={d} byId={byId} onPickCategory={onPickCategory} />
    </>
  );
}
