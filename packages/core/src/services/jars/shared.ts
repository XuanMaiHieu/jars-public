import {
  categories,
  incomeRules,
  jarCategories,
  jarEntries,
  jarOverrides,
  jars,
  loanEntries,
  loans,
  transactions,
} from "@jars/db";
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  sql,
  sum,
} from "drizzle-orm";
import type { JarsDb, JarsTx } from "../../db";
import { JarsError } from "../../domain/errors";
import { isGoalParentEligible } from "../../jars";

export type Reader = JarsDb | JarsTx;
export type JarRow = typeof jars.$inferSelect;
export type IncomeRuleRow = typeof incomeRules.$inferSelect;

export const BPS_MAX = 10_000;

export function liveJarRow(r: Reader, id: string): JarRow {
  const row = r
    .select()
    .from(jars)
    .where(and(eq(jars.id, id), isNull(jars.deletedAt)))
    .get();
  if (!row) throw new JarsError("NOT_FOUND", `Jar ${id} not found`);
  return row;
}

export function liveRuleRow(r: Reader, id: string): IncomeRuleRow {
  const row = r
    .select()
    .from(incomeRules)
    .where(and(eq(incomeRules.id, id), isNull(incomeRules.deletedAt)))
    .get();
  if (!row) throw new JarsError("NOT_FOUND", `IncomeRule ${id} not found`);
  return row;
}

export function liveJarsOrdered(r: Reader): JarRow[] {
  return r
    .select()
    .from(jars)
    .where(isNull(jars.deletedAt))
    .orderBy(asc(jars.sortOrder), asc(jars.id))
    .all();
}

export function openJarsOrdered(r: Reader): JarRow[] {
  return liveJarsOrdered(r).filter((j) => j.status !== "closed");
}

/**
 * Điều kiện LEFT JOIN `jar_overrides`: chỉ tính override còn sống trỏ tới hũ
 * đang mở; override trỏ tới hũ đã xoá/đóng trở thành NULL để rơi về hũ danh mục.
 */
export function activeOverrideJoinCond(openJarIds: readonly string[]) {
  return and(
    eq(jarOverrides.transactionId, transactions.id),
    isNull(jarOverrides.deletedAt),
    openJarIds.length > 0 ? inArray(jarOverrides.jarId, openJarIds) : sql`0`,
  );
}

export function liveCategoryJarMap(
  r: Reader,
  openJarIds: ReadonlySet<string>,
): Map<string, string> {
  const rows = r
    .select({
      categoryId: jarCategories.categoryId,
      jarId: jarCategories.jarId,
    })
    .from(jarCategories)
    .where(isNull(jarCategories.deletedAt))
    .all();
  const map = new Map<string, string>();
  for (const row of rows) {
    if (openJarIds.has(row.jarId)) {
      map.set(row.categoryId, row.jarId);
    }
  }
  return map;
}

/**
 * Biến động mượn·nợ (PRD-05 §2) tính từ `startDate` của hũ saving đầu tiên
 * đến `untilIso`.
 */
export function loanNetSince(
  r: Reader,
  startDate: string,
  untilIso: string,
  untilInclusive: boolean,
): number {
  const startIso = `${startDate}T00:00:00+07:00`;
  const effect = sql<
    number | null
  >`sum(case when ${loanEntries.kind} = 'forgive' then 0 when (${loans.direction} = 'lend') = (${loanEntries.kind} = 'repayment') then ${loanEntries.amount} else -${loanEntries.amount} end)`;
  const row = r
    .select({ net: effect })
    .from(loanEntries)
    .innerJoin(loans, eq(loans.id, loanEntries.loanId))
    .where(
      and(
        isNull(loanEntries.deletedAt),
        isNull(loans.deletedAt),
        gte(loanEntries.occurredAt, startIso),
        untilInclusive
          ? lte(loanEntries.occurredAt, untilIso)
          : lt(loanEntries.occurredAt, untilIso),
      ),
    )
    .get();
  return Number(row?.net ?? 0);
}

export { investNetSince } from "../../investments/balance-sql";

/** Số dư hiện tại (không gồm loanNet) và tổng đã chi của một hũ đơn lẻ. */
export function singleJarLedgerAndSpend(
  r: Reader,
  jar: JarRow,
  untilIso: string,
): { balance: number; spent: number } {
  const entryRow = r
    .select({ net: sum(jarEntries.amount) })
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.jarId, jar.id),
        isNull(jarEntries.deletedAt),
        lte(jarEntries.occurredAt, untilIso),
      ),
    )
    .get();
  const entriesNet = Number(entryRow?.net ?? 0);

  if (jar.status === "closed") {
    // Hũ đã đóng không nhận chi: override trỏ tới hũ đóng rơi về hũ danh mục.
    return { balance: entriesNet, spent: 0 };
  }

  const openJarIds = openJarsOrdered(r).map((j) => j.id);
  const catIds = r
    .select({ categoryId: jarCategories.categoryId })
    .from(jarCategories)
    .where(
      and(eq(jarCategories.jarId, jar.id), isNull(jarCategories.deletedAt)),
    )
    .all()
    .map((c) => c.categoryId);

  const startIso = `${jar.startDate}T00:00:00+07:00`;
  const spendCond =
    catIds.length > 0
      ? sql`(${jarOverrides.jarId} = ${jar.id} OR (${jarOverrides.jarId} IS NULL AND ${inArray(transactions.categoryId, catIds)}))`
      : sql`${jarOverrides.jarId} = ${jar.id}`;

  const spendRow = r
    .select({ total: sum(transactions.amount) })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(jarOverrides, activeOverrideJoinCond(openJarIds))
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(categories.type, "expense"),
        gte(transactions.occurredAt, startIso),
        lte(transactions.occurredAt, untilIso),
        spendCond,
      ),
    )
    .get();

  const spent = Number(spendRow?.total ?? 0);
  return { balance: entriesNet - spent, spent };
}

export function assertGoalLimits(
  tx: Reader,
  opts: {
    excludeJarId?: string;
    parentId: string | null;
    feedBps: number | null;
  },
): void {
  const openGoals = tx
    .select()
    .from(jars)
    .where(
      and(
        isNull(jars.deletedAt),
        eq(jars.kind, "goal"),
        ne(jars.status, "closed"),
      ),
    )
    .all()
    .filter((g) => g.id !== opts.excludeJarId);

  if (opts.parentId !== null && opts.feedBps !== null) {
    const siblingBps = openGoals
      .filter((g) => g.parentId === opts.parentId)
      .reduce((s, g) => s + (g.feedBps ?? 0), 0);
    if (siblingBps + opts.feedBps > BPS_MAX) {
      throw new JarsError(
        "VALIDATION",
        "Tổng tỉ lệ nhận của các mục tiêu thuộc cùng hũ mẹ không được quá 100%",
      );
    }
  }
}

export function assertEligibleParent(tx: Reader, parentId: string): JarRow {
  const parent = liveJarRow(tx, parentId);
  if (parent.status === "closed") {
    throw new JarsError("VALIDATION", "Hũ mẹ đã đóng");
  }
  if (!isGoalParentEligible(parent)) {
    throw new JarsError(
      "VALIDATION",
      "Hũ mục tiêu chỉ được tách từ hũ Tăng trưởng, Hưởng thụ, Quà & Lễ, Sức khỏe hoặc Thiết yếu",
    );
  }
  return parent;
}
