import { budgetAmounts, budgets, categories, transactions } from "@jars/db";
import { and, asc, eq, gte, isNull, lt, max, min, sql, sum } from "drizzle-orm";
import { z } from "zod";
import {
  type AmountRow,
  chainSpan,
  dailySeries,
  evaluateBudget,
  historyOf,
  median,
  roundUpTo50k,
  type SpendRow,
  scopeMatcher,
  spentPerPeriod,
  targetPeriod,
} from "../budgets/calc";
import { toBudget } from "../budgets/category-ids";
import {
  calendarPeriod,
  firstPeriodOf,
  lastPeriodOf,
  nextPeriod,
  periodOf,
  periodsEndingAt,
} from "../budgets/period";
import { type JarsDb, type JarsTx, runTx } from "../db";
import { JarsError } from "../domain/errors";
import { budgetAmountId } from "../domain/ids";
import {
  budgetInputSchema,
  budgetPatchSchema,
  budgetShapeIssues,
  budgetSuggestQuerySchema,
  dateSchema,
  uuidSchema,
} from "../domain/schemas";
import type {
  Budget,
  BudgetDetail,
  BudgetPeriodRange,
  BudgetView,
  UnbudgetedSpend,
} from "../domain/types";
import { addDays } from "../stats/period";
import { toVnIso } from "../time";
import { parseOrThrow, type ServiceContext } from "./context";

type Reader = JarsDb | JarsTx;
type BudgetRow = typeof budgets.$inferSelect;

/** Periods used by the suggestion median (PRD-04 §4.5). */
const SUGGEST_PERIODS = { week: 8, month: 6, year: 2 } as const;
/** `getBudget` history length (BudgetDetail contract). */
const HISTORY_PERIODS = 6;

const anchorQuerySchema = z.object({ anchor: dateSchema.optional() });

export function createBudgetService(db: JarsDb, ctx: ServiceContext) {
  const todayVn = (): string => toVnIso(ctx.now()).slice(0, 10);

  function liveRow(r: Reader, id: string): BudgetRow {
    const row = r
      .select()
      .from(budgets)
      .where(and(eq(budgets.id, id), isNull(budgets.deletedAt)))
      .get();
    if (!row) throw new JarsError("NOT_FOUND", `Budget ${id} not found`);
    return row;
  }

  function liveBudgets(r: Reader): Budget[] {
    return r
      .select()
      .from(budgets)
      .where(isNull(budgets.deletedAt))
      .orderBy(asc(budgets.sortOrder), asc(budgets.id))
      .all()
      .map(toBudget);
  }

  /** Live limit rows grouped by budget, `effectiveFrom` ascending. */
  function liveAmounts(r: Reader): Map<string, AmountRow[]> {
    const rows = r
      .select()
      .from(budgetAmounts)
      .where(isNull(budgetAmounts.deletedAt))
      .orderBy(asc(budgetAmounts.effectiveFrom))
      .all();
    const out = new Map<string, AmountRow[]>();
    for (const a of rows) {
      const list = out.get(a.budgetId) ?? [];
      list.push({ effectiveFrom: a.effectiveFrom, amount: a.amount });
      out.set(a.budgetId, list);
    }
    return out;
  }

  /**
   * The only spend query: live expense transactions (deleted categories
   * included, checkpoints never) summed per (category, Vietnam day) over
   * `[from, to]`, sorted by day. Budgets then add these up in JS.
   */
  function spendRows(r: Reader, from: string, to: string): SpendRow[] {
    const day = sql<string>`substr(${transactions.occurredAt}, 1, 10)`;
    return r
      .select({
        categoryId: transactions.categoryId,
        day,
        total: sum(transactions.amount),
      })
      .from(transactions)
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(
          isNull(transactions.deletedAt),
          eq(categories.type, "expense"),
          gte(transactions.occurredAt, `${from}T00:00:00+07:00`),
          lt(transactions.occurredAt, `${addDays(to, 1)}T00:00:00+07:00`),
        ),
      )
      .groupBy(transactions.categoryId, day)
      .orderBy(asc(day))
      .all()
      .map((x) => ({
        categoryId: x.categoryId,
        day: x.day,
        amount: Number(x.total ?? 0),
      }));
  }

  /** Periods a budget's view needs, as one `[from, to]` day range (null = none). */
  function neededRange(
    b: Budget,
    anchor: string,
    minimum: number,
  ): { from: string; to: string } | null {
    const { period } = targetPeriod(b, anchor);
    if (period === null) return null;
    const periods = periodsEndingAt(b, period, chainSpan(b, minimum));
    return {
      from: periods[0]?.firstDay ?? period.firstDay,
      to: period.lastDay,
    };
  }

  function mergeRange(
    ranges: ({ from: string; to: string } | null)[],
  ): { from: string; to: string } | null {
    const present = ranges.filter((x) => x !== null);
    // `YYYY-MM-DD` strings sort chronologically.
    const from = present.map((x) => x.from).sort()[0];
    const to = present
      .map((x) => x.to)
      .sort()
      .reverse()[0];
    return from === undefined || to === undefined ? null : { from, to };
  }

  function upsertAmount(
    tx: JarsTx,
    budgetId: string,
    effectiveFrom: string,
    amount: number,
  ): void {
    const now = ctx.now();
    tx.insert(budgetAmounts)
      .values({
        id: budgetAmountId(budgetId, effectiveFrom),
        budgetId,
        effectiveFrom,
        amount,
        updatedAt: now,
        deletedAt: null,
        origin: ctx.origin,
      })
      .onConflictDoUpdate({
        target: budgetAmounts.id,
        set: { amount, updatedAt: now, deletedAt: null, origin: ctx.origin },
      })
      .run();
  }

  function evalCtx(anchor: string | undefined) {
    const today = todayVn();
    return {
      today,
      nowMs: Date.parse(ctx.now()),
      anchor: anchor ?? today,
    };
  }

  return {
    /** Live budgets by `sort_order`, one spend query for all of them. */
    list(q?: { anchor?: string }): BudgetView[] {
      const { anchor } = parseOrThrow(anchorQuerySchema, q ?? {});
      const ec = evalCtx(anchor);
      const all = liveBudgets(db);
      const range = mergeRange(all.map((b) => neededRange(b, ec.anchor, 1)));
      const rows = range === null ? [] : spendRows(db, range.from, range.to);
      const amounts = liveAmounts(db);
      return all.map(
        (b) =>
          evaluateBudget(b, amounts.get(b.id) ?? [], rows, ec, chainSpan(b, 1))
            .view,
      );
    },

    get(id: string, q?: { anchor?: string }): BudgetDetail {
      const { anchor } = parseOrThrow(anchorQuerySchema, q ?? {});
      const ec = evalCtx(anchor);
      const b = toBudget(liveRow(db, id));
      const range = neededRange(b, ec.anchor, HISTORY_PERIODS);
      const rows = range === null ? [] : spendRows(db, range.from, range.to);
      const amounts = liveAmounts(db).get(b.id) ?? [];
      const ev = evaluateBudget(
        b,
        amounts,
        rows,
        ec,
        chainSpan(b, HISTORY_PERIODS),
      );
      const counts = scopeMatcher(b);

      const perCategory = new Map<string, number>();
      if (ev.target !== null) {
        for (const r of rows) {
          if (r.day < ev.target.firstDay || r.day > ev.target.lastDay) continue;
          if (!counts(r.categoryId)) continue;
          perCategory.set(
            r.categoryId,
            (perCategory.get(r.categoryId) ?? 0) + r.amount,
          );
        }
      }
      const expenseIds = db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.type, "expense"))
        .all()
        .map((c) => c.id)
        .filter(counts)
        .sort();

      return {
        ...ev.view,
        history: historyOf(ev.chain, HISTORY_PERIODS),
        daily:
          ev.target === null
            ? []
            : dailySeries(ev.target, rows, counts, ec.today),
        categories: [...perCategory]
          .map(([categoryId, amount]) => ({ categoryId, amount }))
          .sort(
            (x, y) =>
              y.amount - x.amount || x.categoryId.localeCompare(y.categoryId),
          ),
        resolvedCategoryIds: expenseIds,
        amounts,
      };
    },

    /** Creates the budget and its first limit (effective from the first period's first day). */
    create(input: unknown): Budget {
      const data = parseOrThrow(budgetInputSchema, input);
      return runTx(db, (tx) => {
        const last = tx
          .select({ m: max(budgets.sortOrder) })
          .from(budgets)
          .where(isNull(budgets.deletedAt))
          .get();
        const { amount, ...fields } = data;
        const row = tx
          .insert(budgets)
          .values({
            ...fields,
            id: ctx.newId(),
            categoryIds: JSON.stringify(fields.categoryIds),
            sortOrder: (last?.m ?? -1) + 1,
            updatedAt: ctx.now(),
            deletedAt: null,
            origin: ctx.origin,
          })
          .returning()
          .get();
        upsertAmount(tx, row.id, firstPeriodOf(fields).firstDay, amount);
        return toBudget(row);
      });
    },

    /**
     * Only the fields given are written; an `amount`-only patch does not
     * touch the `budgets` row (so it never fights a rename or scope change
     * in LWW). `amount` goes to the period holding today (`current`, or the
     * first/last one when the budget has not started / has ended) or to the
     * next one; older periods keep their limit (PRD-04 §7 #2).
     */
    update(id: string, patch: unknown): Budget {
      const data = parseOrThrow(budgetPatchSchema, patch);
      return runTx(db, (tx) => {
        const cur = toBudget(liveRow(tx, id));
        const merged: Budget = {
          ...cur,
          name: data.name ?? cur.name,
          icon: data.icon === undefined ? cur.icon : data.icon,
          color: data.color === undefined ? cur.color : data.color,
          period: data.period ?? cur.period,
          scope: data.scope ?? cur.scope,
          categoryIds: data.categoryIds ?? cur.categoryIds,
          startDate: data.startDate ?? cur.startDate,
          endDate: data.endDate === undefined ? cur.endDate : data.endDate,
          rollover: data.rollover ?? cur.rollover,
          alertPct: data.alertPct ?? cur.alertPct,
        };
        const issues = budgetShapeIssues(merged);
        if (issues.length > 0) {
          throw new JarsError("VALIDATION", issues.join("; "), {
            details: issues,
          });
        }

        let effectiveFrom: string | null = null;
        if (data.amount !== undefined) {
          const today = todayVn();
          const first = firstPeriodOf(merged);
          const ref =
            periodOf(merged, today) ??
            (today < first.firstDay ? first : (lastPeriodOf(merged) ?? first));
          let target: BudgetPeriodRange | null = ref;
          if (data.amountFrom === "next") {
            target = nextPeriod(merged, ref);
            if (target === null || periodOf(merged, target.firstDay) === null) {
              throw new JarsError(
                "VALIDATION",
                "Ngân sách này không có kỳ sau",
              );
            }
          }
          effectiveFrom = target.firstDay;
        }

        const touched =
          data.name !== undefined ||
          data.icon !== undefined ||
          data.color !== undefined ||
          data.period !== undefined ||
          data.scope !== undefined ||
          data.categoryIds !== undefined ||
          data.startDate !== undefined ||
          data.endDate !== undefined ||
          data.rollover !== undefined ||
          data.alertPct !== undefined;
        let out = cur;
        if (touched) {
          out = toBudget(
            tx
              .update(budgets)
              .set({
                name: merged.name,
                icon: merged.icon,
                color: merged.color,
                period: merged.period,
                scope: merged.scope,
                categoryIds: JSON.stringify(merged.categoryIds),
                startDate: merged.startDate,
                endDate: merged.endDate,
                rollover: merged.rollover,
                alertPct: merged.alertPct,
                updatedAt: ctx.now(),
                origin: ctx.origin,
              })
              .where(eq(budgets.id, id))
              .returning()
              .get(),
          );
        }
        if (data.amount !== undefined && effectiveFrom !== null) {
          upsertAmount(tx, id, effectiveFrom, data.amount);
        }
        return out;
      });
    },

    /** Soft-delete the budget and all its live limits with one timestamp. */
    softDelete(id: string): void {
      runTx(db, (tx) => {
        liveRow(tx, id);
        const now = ctx.now();
        tx.update(budgets)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(budgets.id, id))
          .run();
        tx.update(budgetAmounts)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(
            and(
              eq(budgetAmounts.budgetId, id),
              isNull(budgetAmounts.deletedAt),
            ),
          )
          .run();
      });
    },

    /**
     * Undo of `softDelete`: brings back the limits deleted together with the
     * budget (same `deleted_at`); older tombstones stay. Already live:
     * returned as is.
     */
    restore(id: string): Budget {
      return runTx(db, (tx) => {
        const row = tx.select().from(budgets).where(eq(budgets.id, id)).get();
        if (!row) throw new JarsError("NOT_FOUND", `Budget ${id} not found`);
        if (row.deletedAt === null) return toBudget(row);
        const now = ctx.now();
        tx.update(budgetAmounts)
          .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
          .where(
            and(
              eq(budgetAmounts.budgetId, id),
              eq(budgetAmounts.deletedAt, row.deletedAt),
            ),
          )
          .run();
        return toBudget(
          tx
            .update(budgets)
            .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
            .where(eq(budgets.id, id))
            .returning()
            .get(),
        );
      });
    },

    /** `sort_order` = index in `ids` (rows already at that index are not rewritten). */
    reorder(ids: string[]): void {
      const list = parseOrThrow(z.array(uuidSchema), ids);
      runTx(db, (tx) => {
        const byId = new Map(liveBudgets(tx).map((b) => [b.id, b]));
        for (const id of list) {
          if (!byId.has(id)) {
            throw new JarsError("NOT_FOUND", `Budget ${id} not found`);
          }
        }
        for (const [index, id] of list.entries()) {
          if (byId.get(id)?.sortOrder === index) continue;
          tx.update(budgets)
            .set({ sortOrder: index, updatedAt: ctx.now(), origin: ctx.origin })
            .where(eq(budgets.id, id))
            .run();
        }
      });
    },

    /**
     * Median expense of the last full periods in the scope (6 months / 8
     * weeks / 2 years), rounded up to 50.000. Only periods from the first
     * expense ever recorded count (months before the user started tracking
     * are not zeros). Null: `custom`, no data, or a zero median.
     */
    suggestAmount(q: unknown): number | null {
      const data = parseOrThrow(budgetSuggestQuerySchema, q);
      // Only the scope rule applies here: `period` alone says nothing about dates.
      const issues = budgetShapeIssues({
        scope: data.scope,
        categoryIds: data.categoryIds,
      });
      if (issues.length > 0) {
        throw new JarsError("VALIDATION", issues.join("; "), {
          details: issues,
        });
      }
      if (data.period === "custom") return null;
      const earliest = db
        .select({
          d: min(sql<string>`substr(${transactions.occurredAt}, 1, 10)`),
        })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .where(
          and(isNull(transactions.deletedAt), eq(categories.type, "expense")),
        )
        .get()?.d;
      if (!earliest) return null;

      const periods: BudgetPeriodRange[] = [];
      let p = calendarPeriod(data.period, todayVn());
      for (let i = 0; i < SUGGEST_PERIODS[data.period]; i++) {
        p = calendarPeriod(data.period, addDays(p.firstDay, -1));
        if (p.lastDay < earliest) break;
        periods.unshift(p);
      }
      const first = periods[0];
      const last = periods[periods.length - 1];
      if (first === undefined || last === undefined) return null;
      const spent = spentPerPeriod(
        periods,
        spendRows(db, first.firstDay, last.lastDay),
        scopeMatcher(data),
      );
      const m = median(spent);
      return m === null || m <= 0 ? null : roundUpTo50k(m);
    },

    /**
     * Expense of the anchor's month in categories no live budget counts
     * (budgets that have not started or have ended at the anchor do not
     * count). A `scope = all` budget leaves nothing unbudgeted.
     */
    unbudgeted(q?: { anchor?: string }): UnbudgetedSpend {
      const { anchor } = parseOrThrow(anchorQuerySchema, q ?? {});
      const day = anchor ?? todayVn();
      const month = calendarPeriod("month", day);
      const matchers = liveBudgets(db)
        .filter((b) => periodOf(b, day) !== null)
        .map(scopeMatcher);
      const perCategory = new Map<string, number>();
      for (const r of spendRows(db, month.firstDay, month.lastDay)) {
        if (matchers.some((m) => m(r.categoryId))) continue;
        perCategory.set(
          r.categoryId,
          (perCategory.get(r.categoryId) ?? 0) + r.amount,
        );
      }
      const cats = [...perCategory]
        .map(([categoryId, amount]) => ({ categoryId, amount }))
        .sort(
          (x, y) =>
            y.amount - x.amount || x.categoryId.localeCompare(y.categoryId),
        );
      return {
        amount: cats.reduce((s, c) => s + c.amount, 0),
        categories: cats,
      };
    },
  };
}

export type BudgetService = ReturnType<typeof createBudgetService>;
