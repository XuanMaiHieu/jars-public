import { categories, transactions } from "@jars/db";
import { and, count, desc, eq, gte, isNull, lt, sql, sum } from "drizzle-orm";
import { z } from "zod";
import type { JarsDb } from "../db";
import { JarsError } from "../domain/errors";
import { addDays, resolvePeriod, type StatsPeriodInfo } from "../stats/period";
import type {
  StatsBucket,
  StatsQuery,
  StatsResult,
  StatsTopExpense,
} from "../stats/types";
import { toVnIso } from "../time";
import { parseOrThrow, type ServiceContext } from "./context";

const TOP_LIMIT = 8;

const statsQuerySchema = z.object({
  period: z.enum(["week", "month", "year"]),
  anchor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

interface Cell {
  income: number;
  expense: number;
  incomeCount: number;
  expenseCount: number;
}

export function createStatsService(db: JarsDb, ctx: ServiceContext) {
  return {
    getStats(query: StatsQuery): StatsResult {
      const q = parseOrThrow(statsQuerySchema, query);
      let info: StatsPeriodInfo;
      try {
        info = resolvePeriod(
          q.period,
          q.anchor,
          toVnIso(ctx.now()).slice(0, 10),
        );
      } catch (e) {
        throw new JarsError("VALIDATION", "Invalid anchor date", { cause: e });
      }
      const len = q.period === "year" ? 7 : 10;
      const bucketExpr = sql<string>`substr(${transactions.occurredAt}, 1, ${len})`;
      // Giao dịch đã xoá mềm không tính; danh mục xoá mềm vẫn tính (như màn Tháng).
      const inRange = (from: string, to: string) =>
        and(
          isNull(transactions.deletedAt),
          gte(transactions.occurredAt, `${from}T00:00:00+07:00`),
          lt(transactions.occurredAt, `${addDays(to, 1)}T00:00:00+07:00`),
        );

      const rows = db
        .select({
          key: bucketExpr,
          type: categories.type,
          total: sum(transactions.amount),
          n: count(),
        })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .where(inRange(info.prevFrom, info.to))
        .groupBy(bucketExpr, categories.type)
        .all();

      const cells = new Map<string, Cell>();
      for (const r of rows) {
        const cell = cells.get(r.key) ?? {
          income: 0,
          expense: 0,
          incomeCount: 0,
          expenseCount: 0,
        };
        const total = Number(r.total ?? 0);
        if (r.type === "income") {
          cell.income += total;
          cell.incomeCount += r.n;
        } else {
          cell.expense += total;
          cell.expenseCount += r.n;
        }
        cells.set(r.key, cell);
      }

      const toBuckets = (keys: string[]): StatsBucket[] =>
        keys.map((key) => ({
          key,
          income: cells.get(key)?.income ?? 0,
          expense: cells.get(key)?.expense ?? 0,
        }));
      const buckets = toBuckets(info.keys);
      const prevBuckets = toBuckets(info.prevKeys);

      const totals = { income: 0, expense: 0, incomeCount: 0, expenseCount: 0 };
      for (const key of info.keys) {
        const c = cells.get(key);
        if (!c) continue;
        totals.income += c.income;
        totals.expense += c.expense;
        totals.incomeCount += c.incomeCount;
        totals.expenseCount += c.expenseCount;
      }

      const prevTotalsSamePoint = { income: 0, expense: 0 };
      for (const b of prevBuckets.slice(0, info.elapsed)) {
        prevTotalsSamePoint.income += b.income;
        prevTotalsSamePoint.expense += b.expense;
      }

      const topExpense: StatsTopExpense[] = db
        .select({
          categoryId: transactions.categoryId,
          total: sum(transactions.amount),
          n: count(),
        })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .where(and(inRange(info.from, info.to), eq(categories.type, "expense")))
        .groupBy(transactions.categoryId)
        .orderBy(desc(sum(transactions.amount)), transactions.categoryId)
        .limit(TOP_LIMIT)
        .all()
        .map((r) => ({
          categoryId: r.categoryId,
          amount: Number(r.total ?? 0),
          count: r.n,
        }));

      return {
        range: { from: info.from, to: info.to },
        buckets,
        prevBuckets,
        totals,
        prevTotalsSamePoint,
        todayIndex: info.todayIndex,
        topExpense,
      };
    },
  };
}

export type StatsService = ReturnType<typeof createStatsService>;
