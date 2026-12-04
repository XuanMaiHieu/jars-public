import {
  categories,
  jarCategories,
  jarEntries,
  jarOverrides,
  jars,
  transactions,
} from "@jars/db";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  sql,
  sum,
} from "drizzle-orm";
import { z } from "zod";
import type { JarsDb } from "../../db";
import { monthSchema, uuidSchema } from "../../domain/schemas";
import type {
  JarDetail,
  JarEntry,
  JarEntryPeer,
  JarsOverview,
  JarTransactionItem,
  JarView,
  UncategorizedSpend,
} from "../../domain/types";
import { goalProgress } from "../../jars";
import { addDays } from "../../stats/period";
import { sameInstant } from "../../sync/instant";
import { addMonths, monthOf, monthRange, toVnIso } from "../../time";
import { createCheckpointService } from "../checkpoints";
import { parseOrThrow, type ServiceContext } from "../context";
import { buildGoalCyclesView } from "./goal-cycle-queries";
import { attachJarPlans } from "./jar-view-plans";
import {
  activeOverrideJoinCond,
  investNetSince,
  type JarRow,
  liveCategoryJarMap,
  liveJarRow,
  liveJarsOrdered,
  loanNetSince,
  openJarsOrdered,
  type Reader,
  singleJarLedgerAndSpend,
} from "./shared";

const HISTORY_MONTHS = 12;
const monthQuerySchema = z.object({ month: monthSchema.optional() });

interface EntryAggRow {
  jarId: string;
  kind: JarEntry["kind"];
  netUpToNow: number;
  monthPos: number;
  monthNeg: number;
}

interface SpendAggRow {
  categoryId: string;
  overrideJarId: string | null;
  day: string;
  total: number;
  totalUpToNow: number;
  cnt: number;
}

function entryAggregates(
  r: Reader,
  untilVn: string,
  mStart: string,
  mEnd: string,
): EntryAggRow[] {
  return r
    .select({
      jarId: jarEntries.jarId,
      kind: jarEntries.kind,
      netUpToNow: sql<
        number | null
      >`sum(case when ${jarEntries.occurredAt} <= ${untilVn} then ${jarEntries.amount} else 0 end)`,
      monthPos: sql<
        number | null
      >`sum(case when ${jarEntries.occurredAt} >= ${mStart} AND ${jarEntries.occurredAt} < ${mEnd} AND ${jarEntries.amount} > 0 then ${jarEntries.amount} else 0 end)`,
      monthNeg: sql<
        number | null
      >`sum(case when ${jarEntries.occurredAt} >= ${mStart} AND ${jarEntries.occurredAt} < ${mEnd} AND ${jarEntries.amount} < 0 then -${jarEntries.amount} else 0 end)`,
    })
    .from(jarEntries)
    .where(isNull(jarEntries.deletedAt))
    .groupBy(jarEntries.jarId, jarEntries.kind)
    .all()
    .map((x) => ({
      jarId: x.jarId,
      kind: x.kind,
      netUpToNow: Number(x.netUpToNow ?? 0),
      monthPos: Number(x.monthPos ?? 0),
      monthNeg: Number(x.monthNeg ?? 0),
    }));
}

function spendAggregates(
  r: Reader,
  fromDay: string,
  untilVn: string,
): SpendAggRow[] {
  const dayExpr = sql<string>`substr(${transactions.occurredAt}, 1, 10)`;
  return r
    .select({
      categoryId: transactions.categoryId,
      overrideJarId: jarOverrides.jarId,
      day: dayExpr,
      total: sum(transactions.amount),
      totalUpToNow: sql<
        number | null
      >`sum(case when ${transactions.occurredAt} <= ${untilVn} then ${transactions.amount} else 0 end)`,
      cnt: count(),
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(
      jarOverrides,
      and(
        eq(jarOverrides.transactionId, transactions.id),
        isNull(jarOverrides.deletedAt),
      ),
    )
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(categories.type, "expense"),
        gte(transactions.occurredAt, `${fromDay}T00:00:00+07:00`),
      ),
    )
    .groupBy(transactions.categoryId, jarOverrides.jarId, dayExpr)
    .all()
    .map((x) => ({
      categoryId: x.categoryId,
      overrideJarId: x.overrideJarId ?? null,
      day: x.day,
      total: Number(x.total ?? 0),
      totalUpToNow: Number(x.totalUpToNow ?? 0),
      cnt: Number(x.cnt),
    }));
}

export function buildJarViews(
  r: Reader,
  month: string,
  instantIso: string,
): {
  allOpenViews: Map<string, JarView>;
  topLevelViews: JarView[];
  uncategorizedSpend: UncategorizedSpend;
} {
  const untilVn = toVnIso(instantIso);
  const { start: mStart, end: mEnd } = monthRange(month);
  const mFirstDay = `${month}-01`;
  const mLastDay = addDays(mEnd.slice(0, 10), -1);

  const openJars = openJarsOrdered(r);
  const openJarIds = new Set(openJars.map((j) => j.id));
  const openJarById = new Map(openJars.map((j) => [j.id, j]));

  const firstSaving = openJars.find((j) => j.kind === "saving") ?? null;
  const firstSavingLoanNet =
    firstSaving === null
      ? 0
      : loanNetSince(r, firstSaving.startDate, untilVn, true);
  // PRD-06 §4: mua/bán vàng đổi Số dư tiền mặt → cộng vào cùng hũ saving đầu tiên.
  const firstSavingInvestNet =
    firstSaving === null
      ? 0
      : investNetSince(r, firstSaving.startDate, untilVn, true);

  const catToJar = liveCategoryJarMap(r, openJarIds);
  const entryAggs = entryAggregates(r, untilVn, mStart, mEnd);

  const entriesNetByJar = new Map<string, number>();
  const ownMonthPosByJar = new Map<string, number>();
  const ownMonthNegByJar = new Map<string, number>();
  const allocateMonthPosByJar = new Map<string, number>();

  for (const row of entryAggs) {
    entriesNetByJar.set(
      row.jarId,
      (entriesNetByJar.get(row.jarId) ?? 0) + row.netUpToNow,
    );
    if (row.kind === "allocate" || row.kind === "transfer") {
      ownMonthPosByJar.set(
        row.jarId,
        (ownMonthPosByJar.get(row.jarId) ?? 0) + row.monthPos,
      );
    }
    ownMonthNegByJar.set(
      row.jarId,
      (ownMonthNegByJar.get(row.jarId) ?? 0) + row.monthNeg,
    );
    if (row.kind === "allocate") {
      allocateMonthPosByJar.set(
        row.jarId,
        (allocateMonthPosByJar.get(row.jarId) ?? 0) + row.monthPos,
      );
    }
  }

  let minStart = mFirstDay;
  for (const j of openJars) {
    if (j.startDate < minStart) minStart = j.startDate;
  }
  const spendRows = spendAggregates(r, minStart, untilVn);

  const spentUpToNowByJar = new Map<string, number>();
  const monthSpentByJar = new Map<string, number>();
  const uncatByCat = new Map<string, number>();
  let uncatTotal = 0;
  let uncatCount = 0;

  for (const row of spendRows) {
    // Override trỏ tới hũ đã xoá hoặc đã đóng phải rơi về hũ của danh mục.
    const validOverrideJarId =
      row.overrideJarId !== null && openJarById.has(row.overrideJarId)
        ? row.overrideJarId
        : null;
    const effectiveJarId =
      validOverrideJarId ?? catToJar.get(row.categoryId) ?? null;
    const inMonth = row.day >= mFirstDay && row.day <= mLastDay;

    if (effectiveJarId === null) {
      if (inMonth) {
        uncatTotal += row.total;
        uncatCount += row.cnt;
        uncatByCat.set(
          row.categoryId,
          (uncatByCat.get(row.categoryId) ?? 0) + row.total,
        );
      }
      continue;
    }

    const jar = openJarById.get(effectiveJarId);
    if (!jar) continue;
    if (row.day < jar.startDate) continue;

    spentUpToNowByJar.set(
      jar.id,
      (spentUpToNowByJar.get(jar.id) ?? 0) + row.totalUpToNow,
    );
    if (inMonth) {
      monthSpentByJar.set(
        jar.id,
        (monthSpentByJar.get(jar.id) ?? 0) + row.total,
      );
    }
  }

  const childGoalsAllocateSumByParent = new Map<string, number>();
  for (const j of openJars) {
    if (j.kind === "goal" && j.parentId !== null) {
      const allocIn = allocateMonthPosByJar.get(j.id) ?? 0;
      if (allocIn > 0) {
        childGoalsAllocateSumByParent.set(
          j.parentId,
          (childGoalsAllocateSumByParent.get(j.parentId) ?? 0) + allocIn,
        );
      }
    }
  }

  const viewById = new Map<string, JarView>();
  for (const j of openJars) {
    const loanNet = firstSaving?.id === j.id ? firstSavingLoanNet : 0;
    const investNet = firstSaving?.id === j.id ? firstSavingInvestNet : 0;
    const balance =
      (entriesNetByJar.get(j.id) ?? 0) +
      loanNet +
      investNet -
      (spentUpToNowByJar.get(j.id) ?? 0);
    const monthSpent = monthSpentByJar.get(j.id) ?? 0;
    const monthIn =
      (ownMonthPosByJar.get(j.id) ?? 0) +
      (childGoalsAllocateSumByParent.get(j.id) ?? 0);
    const monthOut = monthSpent + (ownMonthNegByJar.get(j.id) ?? 0);

    viewById.set(j.id, {
      ...j,
      balance,
      monthIn,
      monthSpent,
      monthOut,
      loanNet,
      investNet,
      children: [],
      progress: null,
    });
  }

  attachJarPlans(
    r,
    openJars,
    spendRows,
    catToJar,
    openJarById,
    viewById,
    allocateMonthPosByJar,
    untilVn,
  );

  const topLevelViews: JarView[] = [];
  for (const j of openJars) {
    const view = viewById.get(j.id);
    if (!view) continue;
    if (j.kind === "goal" && j.parentId !== null) {
      const parentView = viewById.get(j.parentId);
      if (parentView) {
        parentView.children.push(view);
        continue;
      }
    }
    topLevelViews.push(view);
  }

  const uncategorizedSpend: UncategorizedSpend = {
    amount: uncatTotal,
    count: uncatCount,
    categories: [...uncatByCat.entries()]
      .map(([categoryId, amount]) => ({ categoryId, amount }))
      .sort(
        (a, b) =>
          b.amount - a.amount || a.categoryId.localeCompare(b.categoryId),
      ),
  };

  return { allOpenViews: viewById, topLevelViews, uncategorizedSpend };
}

function buildClosedJarView(
  r: Reader,
  j: JarRow,
  month: string,
  instantIso: string,
): JarView {
  const untilVn = toVnIso(instantIso);
  const todayVn = untilVn.slice(0, 10);
  const { start: mStart, end: mEnd } = monthRange(month);
  const { balance } = singleJarLedgerAndSpend(r, j, untilVn);
  const monthRow = r
    .select({
      pos: sql<
        number | null
      >`sum(case when ${jarEntries.amount} > 0 and ${jarEntries.kind} = 'allocate' then ${jarEntries.amount} else 0 end)`,
      neg: sql<
        number | null
      >`sum(case when ${jarEntries.amount} < 0 then -${jarEntries.amount} else 0 end)`,
    })
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.jarId, j.id),
        isNull(jarEntries.deletedAt),
        gte(jarEntries.occurredAt, mStart),
        lt(jarEntries.occurredAt, mEnd),
      ),
    )
    .get();

  return {
    ...j,
    balance,
    monthIn: Number(monthRow?.pos ?? 0),
    monthSpent: 0,
    monthOut: Number(monthRow?.neg ?? 0),
    loanNet: 0,
    investNet: 0,
    children: [],
    progress:
      j.kind === "goal" && j.target !== null && j.deadline !== null
        ? goalProgress(
            j.target,
            balance,
            j.deadline,
            todayVn,
            j.feedMonthly == null
              ? undefined
              : {
                  feedMonthly: j.feedMonthly,
                  monthReceived: Number(monthRow?.pos ?? 0),
                },
            buildGoalCyclesView(j, balance, [], [], todayVn) ?? undefined,
          )
        : null,
  };
}

export function listJarsOverview(
  db: JarsDb,
  ctx: ServiceContext,
  pendingIncome: number,
  q?: { month?: string },
): JarsOverview {
  const parsed = parseOrThrow(monthQuerySchema, q ?? {});
  const instantIso = ctx.now();
  const month = parsed.month ?? monthOf(instantIso);
  const { allOpenViews, topLevelViews, uncategorizedSpend } = buildJarViews(
    db,
    month,
    instantIso,
  );

  const { balance } = createCheckpointService(db, ctx).balance(instantIso);
  let totalJarBalance = 0;
  for (const v of allOpenViews.values()) {
    totalJarBalance += v.balance;
  }

  return {
    month,
    balance,
    unallocated: balance === null ? null : balance - totalJarBalance,
    jars: topLevelViews,
    uncategorizedSpend,
    pendingIncome,
  };
}

function buildEntryPeers(
  r: Reader,
  entries: readonly JarEntry[],
): Record<string, JarEntryPeer[]> {
  if (entries.length === 0) return {};

  const transferGroups = [
    ...new Set(
      entries
        .filter((e) => e.kind === "transfer" && e.transferGroup !== null)
        .map((e) => e.transferGroup as string),
    ),
  ];
  const allocateTxIds = [
    ...new Set(
      entries
        .filter((e) => e.kind === "allocate" && e.sourceTxId !== null)
        .map((e) => e.sourceTxId as string),
    ),
  ];
  const seedOccurredAts = [
    ...new Set(
      entries.filter((e) => e.kind === "seed").map((e) => e.occurredAt),
    ),
  ];

  if (
    transferGroups.length === 0 &&
    allocateTxIds.length === 0 &&
    seedOccurredAts.length === 0
  ) {
    return {};
  }

  const allJars = r
    .select({
      id: jars.id,
      name: jars.name,
      icon: jars.icon,
      color: jars.color,
      sortOrder: jars.sortOrder,
    })
    .from(jars)
    .orderBy(asc(jars.sortOrder), asc(jars.id))
    .all();
  const jarInfoById = new Map(allJars.map((j) => [j.id, j]));
  const jarRank = new Map(allJars.map((j, idx) => [j.id, idx]));

  const toPeer = (row: { jarId: string; amount: number }): JarEntryPeer => {
    const info = jarInfoById.get(row.jarId);
    return info
      ? {
          jarId: row.jarId,
          amount: row.amount,
          jarName: info.name,
          jarIcon: info.icon,
          jarColor: info.color,
        }
      : { jarId: row.jarId, amount: row.amount };
  };

  const sortByJarOrder = (a: JarEntryPeer, b: JarEntryPeer) =>
    (jarRank.get(a.jarId) ?? Number.MAX_SAFE_INTEGER) -
      (jarRank.get(b.jarId) ?? Number.MAX_SAFE_INTEGER) ||
    a.jarId.localeCompare(b.jarId);

  const transferRows =
    transferGroups.length > 0
      ? r
          .select()
          .from(jarEntries)
          .where(
            and(
              isNull(jarEntries.deletedAt),
              eq(jarEntries.kind, "transfer"),
              inArray(jarEntries.transferGroup, transferGroups),
            ),
          )
          .all()
      : [];

  const allocateRows =
    allocateTxIds.length > 0
      ? r
          .select()
          .from(jarEntries)
          .where(
            and(
              isNull(jarEntries.deletedAt),
              eq(jarEntries.kind, "allocate"),
              inArray(jarEntries.sourceTxId, allocateTxIds),
            ),
          )
          .all()
      : [];

  const seedRows =
    seedOccurredAts.length > 0
      ? r
          .select()
          .from(jarEntries)
          .where(
            and(
              isNull(jarEntries.deletedAt),
              eq(jarEntries.kind, "seed"),
              inArray(jarEntries.occurredAt, seedOccurredAts),
            ),
          )
          .all()
      : [];

  const out: Record<string, JarEntryPeer[]> = {};
  for (const e of entries) {
    if (e.kind === "transfer" && e.transferGroup !== null) {
      const peers = transferRows
        .filter((p) => p.transferGroup === e.transferGroup && p.id !== e.id)
        .map(toPeer)
        .sort(sortByJarOrder);
      if (peers.length > 0) out[e.id] = peers;
    } else if (e.kind === "allocate" && e.sourceTxId !== null) {
      const peers = allocateRows
        .filter(
          (p) =>
            p.sourceTxId === e.sourceTxId &&
            p.jarId !== e.jarId &&
            p.id !== e.id,
        )
        .map(toPeer)
        .sort(sortByJarOrder);
      if (peers.length > 0) out[e.id] = peers;
    } else if (e.kind === "seed") {
      // Đợt seed được ghi trong cùng 1 transaction nên có chung occurredAt, origin và updatedAt (so theo instant).
      const peers = seedRows
        .filter(
          (p) =>
            p.id !== e.id &&
            p.occurredAt === e.occurredAt &&
            p.origin === e.origin &&
            sameInstant(p.updatedAt, e.updatedAt),
        )
        .map(toPeer)
        .sort(sortByJarOrder);
      if (peers.length > 0) out[e.id] = peers;
    }
  }
  return out;
}

export function getJarDetail(
  db: JarsDb,
  ctx: ServiceContext,
  id: string,
  q?: { month?: string },
): JarDetail {
  const jarId = parseOrThrow(uuidSchema, id);
  const parsed = parseOrThrow(monthQuerySchema, q ?? {});
  const instantIso = ctx.now();
  const month = parsed.month ?? monthOf(instantIso);

  const row = liveJarRow(db, jarId);
  const { allOpenViews } = buildJarViews(db, month, instantIso);
  const view =
    allOpenViews.get(jarId) ?? buildClosedJarView(db, row, month, instantIso);

  const allJarCatIds = db
    .select({ categoryId: jarCategories.categoryId })
    .from(jarCategories)
    .where(and(eq(jarCategories.jarId, jarId), isNull(jarCategories.deletedAt)))
    .all()
    .map((c) => c.categoryId);

  const categoryIds = db
    .select({ categoryId: jarCategories.categoryId })
    .from(jarCategories)
    .innerJoin(categories, eq(categories.id, jarCategories.categoryId))
    .where(
      and(
        eq(jarCategories.jarId, jarId),
        isNull(jarCategories.deletedAt),
        isNull(categories.deletedAt),
        eq(categories.type, "expense"),
      ),
    )
    .all()
    .map((c) => c.categoryId)
    .sort();

  const { start: mStart, end: mEnd } = monthRange(month);
  const entries = db
    .select()
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.jarId, jarId),
        isNull(jarEntries.deletedAt),
        gte(jarEntries.occurredAt, mStart),
        lt(jarEntries.occurredAt, mEnd),
      ),
    )
    .orderBy(
      desc(jarEntries.occurredAt),
      desc(jarEntries.updatedAt),
      desc(jarEntries.id),
    )
    .all();

  const startIso = `${row.startDate}T00:00:00+07:00`;
  const effectiveFrom = mStart > startIso ? mStart : startIso;
  const openJarIds = openJarsOrdered(db).map((j) => j.id);
  const spendCond =
    allJarCatIds.length > 0
      ? sql`(${jarOverrides.jarId} = ${jarId} OR (${jarOverrides.jarId} IS NULL AND ${inArray(transactions.categoryId, allJarCatIds)}))`
      : sql`${jarOverrides.jarId} = ${jarId}`;

  const txRows =
    row.status === "closed" || effectiveFrom >= mEnd
      ? []
      : db
          .select({
            id: transactions.id,
            occurredAt: transactions.occurredAt,
            categoryId: transactions.categoryId,
            amount: transactions.amount,
            note: transactions.note,
            updatedAt: transactions.updatedAt,
            deletedAt: transactions.deletedAt,
            origin: transactions.origin,
            categoryName: categories.name,
            categoryType: categories.type,
            categoryIcon: categories.icon,
            categoryColor: categories.color,
            overrideJarId: jarOverrides.jarId,
          })
          .from(transactions)
          .innerJoin(categories, eq(categories.id, transactions.categoryId))
          .leftJoin(jarOverrides, activeOverrideJoinCond(openJarIds))
          .where(
            and(
              isNull(transactions.deletedAt),
              eq(categories.type, "expense"),
              gte(transactions.occurredAt, effectiveFrom),
              lt(transactions.occurredAt, mEnd),
              spendCond,
            ),
          )
          .orderBy(desc(transactions.occurredAt), desc(transactions.updatedAt))
          .all();

  const jarTxs: JarTransactionItem[] = txRows.map(
    ({
      categoryName,
      categoryType,
      categoryIcon,
      categoryColor,
      overrideJarId,
      ...t
    }) => ({
      ...t,
      category: {
        name: categoryName,
        type: categoryType,
        icon: categoryIcon,
        color: categoryColor,
      },
      overridden: overrideJarId === jarId,
    }),
  );

  // 12 tháng gần nhất kết thúc tại `month`, cũ nhất trước.
  const firstSaving = liveJarsOrdered(db).find(
    (j) => j.kind === "saving" && j.status !== "closed",
  );
  const isFirstSaving = firstSaving?.id === jarId;
  const history: { month: string; balance: number }[] = [];
  for (let i = HISTORY_MONTHS - 1; i >= 0; i--) {
    const m = addMonths(month, -i);
    const { end } = monthRange(m);
    const entryRow = db
      .select({ net: sum(jarEntries.amount) })
      .from(jarEntries)
      .where(
        and(
          eq(jarEntries.jarId, jarId),
          isNull(jarEntries.deletedAt),
          lt(jarEntries.occurredAt, end),
        ),
      )
      .get();
    const spendRow =
      row.status === "closed"
        ? { total: 0 }
        : db
            .select({ total: sum(transactions.amount) })
            .from(transactions)
            .innerJoin(categories, eq(categories.id, transactions.categoryId))
            .leftJoin(jarOverrides, activeOverrideJoinCond(openJarIds))
            .where(
              and(
                isNull(transactions.deletedAt),
                eq(categories.type, "expense"),
                gte(transactions.occurredAt, startIso),
                lt(transactions.occurredAt, end),
                spendCond,
              ),
            )
            .get();
    const histLoanNet = isFirstSaving
      ? loanNetSince(db, row.startDate, end, false) +
        investNetSince(db, row.startDate, end, false)
      : 0;
    history.push({
      month: m,
      balance:
        Number(entryRow?.net ?? 0) + histLoanNet - Number(spendRow?.total ?? 0),
    });
  }

  const entryPeers = buildEntryPeers(db, entries);

  return {
    ...view,
    categoryIds,
    entries,
    entryPeers,
    transactions: jarTxs,
    history,
  };
}
