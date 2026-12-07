import { categories, jarEntries, jarOverrides, transactions } from "@jars/db";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import type {
  GoalCycleInput,
  GoalCycleSkip,
  GoalCycleSpend,
} from "../../jars/goal-cycles";
import { toVnIso } from "../../time";
import { loadGoalSkipsByJar } from "./goal-cycle-queries";
import {
  activeOverrideJoinCond,
  type JarRow,
  liveCategoryJarMap,
  liveJarsOrdered,
  openJarsOrdered,
  type Reader,
} from "./shared";

/** Hũ mục tiêu đã có đủ `target` và `deadline`. */
export type GoalWithPlan = JarRow & {
  kind: "goal";
  target: number;
  deadline: string;
};

export function isGoalWithPlan(jar: JarRow | undefined): jar is GoalWithPlan {
  return jar?.kind === "goal" && jar.target !== null && jar.deadline !== null;
}

export function toGoalCycleInput(
  goal: GoalWithPlan,
  state: GoalBatchState,
): GoalCycleInput {
  return {
    target: goal.target,
    deadline: goal.deadline,
    renewMonths: goal.renewMonths ?? null,
    cycleStart: goal.cycleStart ?? goal.startDate,
    status: goal.status,
    balance: state.balanceByJar.get(goal.id) ?? 0,
    spends: state.spendsByJar.get(goal.id) ?? [],
    skips: state.skipsByJar.get(goal.id) ?? [],
  };
}

/** Kết quả đọc hàng loạt cho danh sách mục tiêu (dùng ở `previewAllocation`, `applyAllocation`). */
export interface GoalBatchState {
  balanceByJar: Map<string, number>;
  spendsByJar: Map<string, GoalCycleSpend[]>;
  skipsByJar: Map<string, GoalCycleSkip[]>;
}

interface GoalSpendTxRow {
  id: string;
  occurredAt: string;
  amount: number;
  jarId: string;
}

/**
 * Tải số dư, chi theo kỳ (override hợp lệ hoặc danh mục gán vào hũ) và skip
 * cho tập mục tiêu theo lô (không N+1), đồng nhất phép gán hũ với `listJars`.
 */
export function loadGoalBatchState(
  r: Reader,
  goals: readonly JarRow[],
  untilVn: string,
  excludeAllocateSourceTxId?: string,
): GoalBatchState {
  const balanceByJar = new Map<string, number>();
  const spendsByJar = new Map<string, GoalCycleSpend[]>();
  const skipsByJar = new Map<string, GoalCycleSkip[]>();
  if (goals.length === 0) {
    return { balanceByJar, spendsByJar, skipsByJar };
  }

  const goalIds = goals.map((g) => g.id);
  const goalById = new Map(goals.map((g) => [g.id, g]));
  const entriesNetByJar = loadGoalEntriesNet(
    r,
    goalIds,
    untilVn,
    excludeAllocateSourceTxId,
  );
  const spendRows = loadEffectiveGoalSpends(r, goals, goalById, untilVn);
  const spentTotalByJar = accumulateGoalSpends(
    spendRows,
    goalById,
    spendsByJar,
  );

  for (const g of goals) {
    const entriesNet = entriesNetByJar.get(g.id) ?? 0;
    const spent = spentTotalByJar.get(g.id) ?? 0;
    balanceByJar.set(g.id, entriesNet - spent);
  }
  for (const [k, v] of loadGoalSkipsByJar(r, goalIds)) {
    skipsByJar.set(k, v);
  }
  return { balanceByJar, spendsByJar, skipsByJar };
}

function loadGoalEntriesNet(
  r: Reader,
  goalIds: readonly string[],
  untilVn: string,
  excludeAllocateSourceTxId?: string,
): Map<string, number> {
  const entryConds = [
    inArray(jarEntries.jarId, [...goalIds]),
    isNull(jarEntries.deletedAt),
    lte(jarEntries.occurredAt, untilVn),
  ];
  if (excludeAllocateSourceTxId !== undefined) {
    entryConds.push(
      sql`NOT (${jarEntries.kind} = 'allocate' AND ${jarEntries.sourceTxId} = ${excludeAllocateSourceTxId})`,
    );
  }
  const rows = r
    .select({
      jarId: jarEntries.jarId,
      net: sql<number | null>`sum(${jarEntries.amount})`,
    })
    .from(jarEntries)
    .where(and(...entryConds))
    .groupBy(jarEntries.jarId)
    .all();
  return new Map(rows.map((row) => [row.jarId, Number(row.net ?? 0)]));
}

function loadEffectiveGoalSpends(
  r: Reader,
  goals: readonly JarRow[],
  goalById: ReadonlyMap<string, JarRow>,
  untilVn: string,
): GoalSpendTxRow[] {
  const openJarIds = openJarsOrdered(r).map((j) => j.id);
  const openJarIdSet = new Set(openJarIds);
  const liveJarIds = liveJarsOrdered(r).map((j) => j.id);
  const openGoalIds = goals
    .map((g) => g.id)
    .filter((id) => openJarIdSet.has(id));
  if (openGoalIds.length === 0) return [];

  let minStart = goals[0]?.startDate ?? "9999-12-31";
  for (const g of goals) {
    if (g.startDate < minStart) minStart = g.startDate;
  }
  const minStartIso = `${minStart}T00:00:00+07:00`;

  const overrideRows = loadOverrideGoalSpends(
    r,
    openGoalIds,
    minStartIso,
    untilVn,
  );
  const catToJar = liveCategoryJarMap(r, openJarIdSet);
  const goalCatIds = [...catToJar.entries()]
    .filter(([, jarId]) => goalById.has(jarId))
    .map(([catId]) => catId);
  if (goalCatIds.length === 0) return overrideRows;

  const categoryRows = loadCategoryGoalSpends(
    r,
    liveJarIds,
    goalCatIds,
    catToJar,
    minStartIso,
    untilVn,
  );
  return [...overrideRows, ...categoryRows];
}

function loadOverrideGoalSpends(
  r: Reader,
  openGoalIds: readonly string[],
  minStartIso: string,
  untilVn: string,
): GoalSpendTxRow[] {
  return r
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      amount: transactions.amount,
      jarId: jarOverrides.jarId,
    })
    .from(jarOverrides)
    .innerJoin(transactions, eq(transactions.id, jarOverrides.transactionId))
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        isNull(jarOverrides.deletedAt),
        inArray(jarOverrides.jarId, [...openGoalIds]),
        isNull(transactions.deletedAt),
        eq(categories.type, "expense"),
        gte(transactions.occurredAt, minStartIso),
        lte(transactions.occurredAt, untilVn),
      ),
    )
    .all();
}

function loadCategoryGoalSpends(
  r: Reader,
  openJarIds: readonly string[],
  goalCatIds: readonly string[],
  catToJar: ReadonlyMap<string, string>,
  minStartIso: string,
  untilVn: string,
): GoalSpendTxRow[] {
  const rows = r
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      amount: transactions.amount,
      categoryId: transactions.categoryId,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(jarOverrides, activeOverrideJoinCond(openJarIds))
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(categories.type, "expense"),
        inArray(transactions.categoryId, [...goalCatIds]),
        isNull(jarOverrides.jarId),
        gte(transactions.occurredAt, minStartIso),
        lte(transactions.occurredAt, untilVn),
      ),
    )
    .all();
  return rows.flatMap((row) => {
    const jarId = catToJar.get(row.categoryId);
    return jarId ? [{ ...row, jarId }] : [];
  });
}

function accumulateGoalSpends(
  txRows: readonly GoalSpendTxRow[],
  goalById: ReadonlyMap<string, JarRow>,
  spendsByJar: Map<string, GoalCycleSpend[]>,
): Map<string, number> {
  const spentTotalByJar = new Map<string, number>();
  for (const tx of txRows) {
    const goal = goalById.get(tx.jarId);
    if (!goal) continue;
    const date = toVnIso(tx.occurredAt).slice(0, 10);
    if (date < goal.startDate) continue;
    spentTotalByJar.set(
      goal.id,
      (spentTotalByJar.get(goal.id) ?? 0) + tx.amount,
    );
    const anchor = goal.cycleStart ?? goal.startDate;
    if (date >= anchor) {
      const list = spendsByJar.get(goal.id) ?? [];
      list.push({
        id: tx.id,
        occurredAt: tx.occurredAt,
        date,
        amount: tx.amount,
      });
      spendsByJar.set(goal.id, list);
    }
  }
  return spentTotalByJar;
}
