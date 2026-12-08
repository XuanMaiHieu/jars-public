import type { JarView } from "../../domain/types";
import { goalProgress } from "../../jars";
import type { GoalCycleSkip, GoalCycleSpend } from "../../jars/goal-cycles";
import { buildJarBillsMap } from "./bill-views";
import {
  buildGoalCyclesView,
  type DailySpendRow,
  extractGoalSpendsFromAgg,
  loadGoalSkipsByJar,
} from "./goal-cycle-queries";
import { attachSpendJarMonthlyLimits } from "./monthly-limit-queries";
import type { JarRow, Reader } from "./shared";

/**
 * Gắn `bills` (khoản cố định tháng hiện tại + tháng trước chưa đánh dấu) cho
 * hũ `spend` và `progress.cycles` cho hũ `goal` trong một lượt đọc batch.
 */
export function attachJarPlans(
  r: Reader,
  openJars: readonly JarRow[],
  spendRows: readonly DailySpendRow[],
  catToJar: ReadonlyMap<string, string>,
  liveJarIds: ReadonlySet<string>,
  openJarById: ReadonlyMap<string, JarRow>,
  viewById: ReadonlyMap<string, JarView>,
  allocateMonthPosByJar: ReadonlyMap<string, number>,
  month: string,
  untilVn: string,
): void {
  const todayVn = untilVn.slice(0, 10);
  attachSpendJarBills(r, openJars, viewById, catToJar, liveJarIds, todayVn);
  attachSpendJarMonthlyLimits(
    r,
    openJars,
    viewById,
    catToJar,
    liveJarIds,
    month,
    untilVn,
  );

  const goalJars = openJars.filter(
    (j) => j.kind === "goal" && j.target !== null && j.deadline !== null,
  );
  if (goalJars.length === 0) return;

  attachGoalJarCycles(
    r,
    goalJars,
    spendRows,
    catToJar,
    liveJarIds,
    openJarById,
    viewById,
    allocateMonthPosByJar,
    untilVn,
    todayVn,
  );
}

function attachSpendJarBills(
  r: Reader,
  openJars: readonly JarRow[],
  viewById: ReadonlyMap<string, JarView>,
  catToJar: ReadonlyMap<string, string>,
  liveJarIds: ReadonlySet<string>,
  todayVn: string,
): void {
  const spendJars = openJars.filter((j) => j.kind === "spend");
  const balances = new Map<string, number>();
  for (const [id, v] of viewById) {
    balances.set(id, v.balance);
  }
  const billsMap = buildJarBillsMap(
    r,
    spendJars,
    balances,
    catToJar,
    liveJarIds,
    todayVn,
  );
  for (const j of spendJars) {
    const view = viewById.get(j.id);
    if (view) {
      view.bills = billsMap.get(j.id) ?? null;
    }
  }
}

function attachGoalJarCycles(
  r: Reader,
  goalJars: readonly JarRow[],
  spendRows: readonly DailySpendRow[],
  catToJar: ReadonlyMap<string, string>,
  liveJarIds: ReadonlySet<string>,
  _openJarById: ReadonlyMap<string, JarRow>,
  viewById: ReadonlyMap<string, JarView>,
  allocateMonthPosByJar: ReadonlyMap<string, number>,
  untilVn: string,
  todayVn: string,
): void {
  const goalSpends = extractGoalSpendsFromAgg(
    r,
    goalJars,
    spendRows,
    catToJar,
    liveJarIds,
    untilVn,
  );
  const goalSkips = loadGoalSkipsByJar(
    r,
    goalJars.map((g) => g.id),
  );

  for (const g of goalJars) {
    const view = viewById.get(g.id);
    if (!view || g.target === null || g.deadline === null) continue;
    applyGoalViewProgress(
      g,
      g.target,
      g.deadline,
      view,
      goalSpends.get(g.id) ?? [],
      goalSkips.get(g.id) ?? [],
      allocateMonthPosByJar.get(g.id) ?? 0,
      todayVn,
    );
  }
}

function applyGoalViewProgress(
  jar: JarRow,
  target: number,
  deadline: string,
  view: JarView,
  spends: readonly GoalCycleSpend[],
  skips: readonly GoalCycleSkip[],
  monthReceived: number,
  todayVn: string,
): void {
  const cycles = buildGoalCyclesView(jar, view.balance, spends, skips, todayVn);
  if (!cycles) return;
  const feedOpt =
    jar.feedMonthly == null
      ? undefined
      : { feedMonthly: jar.feedMonthly, monthReceived };
  view.progress = goalProgress(
    target,
    view.balance,
    deadline,
    todayVn,
    feedOpt,
    cycles,
  );
}
