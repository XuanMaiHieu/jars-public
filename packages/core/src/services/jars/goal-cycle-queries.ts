import {
  categories,
  goalCycleMarks,
  jarOverrides,
  transactions,
} from "@jars/db";
import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import type { GoalCyclesView } from "../../domain/jar-plan-views";
import {
  effectiveGoalStatus,
  type GoalCycleInput,
  type GoalCycleSkip,
  type GoalCycleSpend,
  summarizeGoalCycles,
} from "../../jars/goal-cycles";
import { toVnIso } from "../../time";
import type { JarRow, Reader } from "./shared";

/** Dòng chi gom theo (danh mục, override, ngày) từ `spendAggregates`. */
export interface DailySpendRow {
  categoryId: string;
  overrideJarId: string | null;
  day: string;
  totalUpToNow: number;
  cnt: number;
}

/** Xây `GoalCyclesView` đầy đủ cho một hũ mục tiêu. */
export function buildGoalCyclesView(
  jar: JarRow,
  balance: number,
  spends: readonly GoalCycleSpend[],
  skips: readonly GoalCycleSkip[],
  todayVn: string,
): GoalCyclesView | null {
  if (jar.kind !== "goal" || jar.target === null || jar.deadline === null) {
    return null;
  }
  const cycleStart = jar.cycleStart ?? jar.startDate;
  const renewMonths = jar.renewMonths ?? null;
  const input: GoalCycleInput = {
    target: jar.target,
    deadline: jar.deadline,
    renewMonths,
    cycleStart,
    status: jar.status,
    balance,
    spends,
    skips,
  };
  const summary = summarizeGoalCycles(input, todayVn);
  const { status: effectiveStatus, hasExcess } = effectiveGoalStatus(
    input,
    summary,
    todayVn,
  );
  const overdueCycles = collectOverdueCycles(
    summary,
    jar.target,
    jar.deadline,
    renewMonths,
    todayVn,
  );
  return {
    ...summary,
    cycleStart,
    effectiveStatus,
    hasExcess,
    overdueCycles,
    skippedCycles: summary.cycles.filter((c) => c.skipped),
    prepaidCycles: summary.cycles.filter(
      (c) => c.index > summary.currentIndex && c.prepaid > 0,
    ),
  };
}

/** Đọc các dòng skip còn sống cho một tập hũ mục tiêu trong 1 truy vấn. */
export function loadGoalSkipsByJar(
  r: Reader,
  goalIds: readonly string[],
): Map<string, GoalCycleSkip[]> {
  const map = new Map<string, GoalCycleSkip[]>();
  if (goalIds.length === 0) return map;
  const rows = r
    .select({
      jarId: goalCycleMarks.jarId,
      cycleStart: goalCycleMarks.cycleStart,
      cycleDeadline: goalCycleMarks.cycleDeadline,
    })
    .from(goalCycleMarks)
    .where(
      and(
        inArray(goalCycleMarks.jarId, [...goalIds]),
        isNull(goalCycleMarks.deletedAt),
      ),
    )
    .all();
  for (const row of rows) {
    const list = map.get(row.jarId) ?? [];
    list.push({
      cycleStart: row.cycleStart,
      cycleDeadline: row.cycleDeadline,
    });
    map.set(row.jarId, list);
  }
  return map;
}

/**
 * Rút danh sách `GoalCycleSpend` cho mọi mục tiêu đang mở từ `spendRows` có sẵn
 * (PRD-08 §6: không thêm truy vấn theo từng hũ). Chỉ chạy 1 truy vấn phụ cho
 * các ngày có ≥ 2 khoản chi trong cùng một mục tiêu để giữ thứ tự ổn định theo id.
 */
export function extractGoalSpendsFromAgg(
  r: Reader,
  goals: readonly JarRow[],
  spendRows: readonly DailySpendRow[],
  catToJar: ReadonlyMap<string, string>,
  openJarById: ReadonlyMap<string, JarRow>,
  untilVn: string,
): Map<string, GoalCycleSpend[]> {
  const spendsByJar = new Map<string, GoalCycleSpend[]>();
  if (goals.length === 0) return spendsByJar;

  const { dayCountByGoalDay, singleRows } = collectGoalDaySpends(
    goals,
    spendRows,
    catToJar,
    openJarById,
    untilVn.slice(0, 10),
  );
  const { multiDays, multiGoalDayKeys } = findMultiSpendDays(dayCountByGoalDay);

  for (const item of singleRows) {
    if (multiGoalDayKeys.has(`${item.jarId}|${item.day}`)) continue;
    appendGoalSpend(spendsByJar, item.jarId, {
      id: `${item.jarId}:${item.day}`,
      occurredAt: `${item.day}T00:00:00+07:00`,
      date: item.day,
      amount: item.amount,
    });
  }
  if (multiDays.size > 0) {
    loadMultiDayGoalSpends(
      r,
      multiGoalDayKeys,
      multiDays,
      untilVn,
      spendsByJar,
    );
  }
  return spendsByJar;
}

function collectOverdueCycles(
  summary: ReturnType<typeof summarizeGoalCycles>,
  target: number,
  deadline: string,
  renewMonths: number | null,
  todayVn: string,
) {
  if (renewMonths === null) {
    return todayVn > deadline && (summary.cycles[0]?.spentCapped ?? 0) < target
      ? summary.cycles.slice(0, 1)
      : [];
  }
  return summary.cycles.filter(
    (c) =>
      c.index < summary.currentIndex && !c.skipped && c.spentCapped < target,
  );
}

function collectGoalDaySpends(
  goals: readonly JarRow[],
  spendRows: readonly DailySpendRow[],
  catToJar: ReadonlyMap<string, string>,
  openJarById: ReadonlyMap<string, JarRow>,
  todayVn: string,
) {
  const goalById = new Map(goals.map((g) => [g.id, g]));
  const dayCountByGoalDay = new Map<string, number>();
  const singleRows: { jarId: string; day: string; amount: number }[] = [];
  for (const row of spendRows) {
    if (row.totalUpToNow <= 0 || row.day > todayVn) continue;
    const validOverride =
      row.overrideJarId !== null && openJarById.has(row.overrideJarId)
        ? row.overrideJarId
        : null;
    const effectiveJarId =
      validOverride ?? catToJar.get(row.categoryId) ?? null;
    const goal =
      effectiveJarId !== null ? goalById.get(effectiveJarId) : undefined;
    if (!goal || row.day < (goal.cycleStart ?? goal.startDate)) continue;

    const key = `${goal.id}|${row.day}`;
    dayCountByGoalDay.set(key, (dayCountByGoalDay.get(key) ?? 0) + row.cnt);
    singleRows.push({ jarId: goal.id, day: row.day, amount: row.totalUpToNow });
  }
  return { dayCountByGoalDay, singleRows };
}

function findMultiSpendDays(dayCountByGoalDay: ReadonlyMap<string, number>) {
  const multiDays = new Set<string>();
  const multiGoalDayKeys = new Set<string>();
  for (const [key, cnt] of dayCountByGoalDay) {
    if (cnt > 1) {
      multiGoalDayKeys.add(key);
      multiDays.add(key.slice(key.indexOf("|") + 1));
    }
  }
  return { multiDays, multiGoalDayKeys };
}

function appendGoalSpend(
  spendsByJar: Map<string, GoalCycleSpend[]>,
  jarId: string,
  spend: GoalCycleSpend,
): void {
  const list = spendsByJar.get(jarId) ?? [];
  list.push(spend);
  spendsByJar.set(jarId, list);
}

function loadMultiDayGoalSpends(
  r: Reader,
  multiGoalDayKeys: ReadonlySet<string>,
  multiDays: ReadonlySet<string>,
  untilVn: string,
  spendsByJar: Map<string, GoalCycleSpend[]>,
): void {
  const dayExpr = sql<string>`substr(${transactions.occurredAt}, 1, 10)`;
  const multiGoalIds = [
    ...new Set([...multiGoalDayKeys].map((k) => k.slice(0, k.indexOf("|")))),
  ];
  const detailed = r
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      amount: transactions.amount,
      overrideJarId: jarOverrides.jarId,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .innerJoin(
      jarOverrides,
      and(
        eq(jarOverrides.transactionId, transactions.id),
        isNull(jarOverrides.deletedAt),
        inArray(jarOverrides.jarId, multiGoalIds),
      ),
    )
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(categories.type, "expense"),
        lte(transactions.occurredAt, untilVn),
        inArray(dayExpr, [...multiDays]),
      ),
    )
    .all();

  for (const tx of detailed) {
    const date = toVnIso(tx.occurredAt).slice(0, 10);
    if (!multiGoalDayKeys.has(`${tx.overrideJarId}|${date}`)) continue;
    appendGoalSpend(spendsByJar, tx.overrideJarId, {
      id: tx.id,
      occurredAt: tx.occurredAt,
      date,
      amount: tx.amount,
    });
  }
}
