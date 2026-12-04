import { balanceCheckpoints, categories, transactions } from "@jars/db";
import { and, asc, eq, gt, isNull, lt, lte, sql } from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../db";
import {
  balanceAt,
  checkpointAdjustments,
  type MonthBalances,
  monthBalances,
  type NetRange,
  type TxAggregate,
} from "../domain/balance";
import { JarsError } from "../domain/errors";
import {
  checkpointInputSchema,
  checkpointPatchSchema,
  monthSchema,
  occurredAtSchema,
} from "../domain/schemas";
import type {
  BalanceInfo,
  Checkpoint,
  CheckpointListItem,
} from "../domain/types";
import { investEntryNet } from "../investments/balance-sql";
import { loanEntryNet } from "../loans/balance-sql";
import { monthRange, toVnIso } from "../time";
import {
  normalizeVnInstant,
  parseOrThrow,
  type ServiceContext,
} from "./context";

type Reader = JarsDb | JarsTx;

function liveCheckpoint(db: Reader, id: string): Checkpoint {
  const row = db
    .select()
    .from(balanceCheckpoints)
    .where(
      and(eq(balanceCheckpoints.id, id), isNull(balanceCheckpoints.deletedAt)),
    )
    .get();
  if (!row) {
    throw new JarsError("NOT_FOUND", `Checkpoint ${id} not found`);
  }
  return row;
}

/**
 * SQL side of the balance chain: one SUM over live transactions (deleted
 * categories included: their transactions still moved money, FR-12) plus the
 * balance effect of live loan entries of live loans (PRD-05 §2) and of
 * live investment entries of live positions (`investNet`, PRD-06 §4).
 * Income / expense totals elsewhere never include those entries.
 * `occurred_at` is stored as `+07:00`, so bounds are normalised the same way
 * and compared as strings.
 */
export function createTxAggregate(db: Reader): TxAggregate {
  const signed = sql<
    number | null
  >`sum(case when ${categories.type} = 'income' then ${transactions.amount} else -${transactions.amount} end)`;
  return {
    net(range: NetRange): number {
      const until = toVnIso(range.until);
      const conds = [
        isNull(transactions.deletedAt),
        range.untilInclusive
          ? lte(transactions.occurredAt, until)
          : lt(transactions.occurredAt, until),
      ];
      if (range.after !== null) {
        conds.push(gt(transactions.occurredAt, toVnIso(range.after)));
      }
      const row = db
        .select({ net: signed })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .where(and(...conds))
        .get();
      return (
        Number(row?.net ?? 0) +
        loanEntryNet(db, range) +
        investEntryNet(db, range)
      );
    },
  };
}

export function createCheckpointService(db: JarsDb, ctx: ServiceContext) {
  /** Sorted (at, id) as the pure balance functions require. */
  const live = (r: Reader = db): Checkpoint[] =>
    r
      .select()
      .from(balanceCheckpoints)
      .where(isNull(balanceCheckpoints.deletedAt))
      .orderBy(asc(balanceCheckpoints.at), asc(balanceCheckpoints.id))
      .all();

  return {
    /**
     * Newest first, each with its adjustment. With `month`, only that
     * month's checkpoints are returned and computed (one sum each).
     */
    list(q?: { month?: string }): CheckpointListItem[] {
      const month =
        q?.month === undefined ? undefined : parseOrThrow(monthSchema, q.month);
      const all = live();
      const range = month === undefined ? undefined : monthRange(month);
      const adj = checkpointAdjustments(
        all,
        createTxAggregate(db),
        range === undefined ? undefined : { from: range.start, to: range.end },
      );
      return all
        .filter((c) => adj.has(c.id))
        .map((c) => ({ ...c, adjustment: adj.get(c.id) ?? null }))
        .reverse();
    },

    get(id: string): Checkpoint {
      return liveCheckpoint(db, id);
    },

    create(input: unknown): Checkpoint {
      const data = parseOrThrow(checkpointInputSchema, input);
      const at = normalizeVnInstant(data.at, "at");
      return db
        .insert(balanceCheckpoints)
        .values({
          id: ctx.newId(),
          at,
          amount: data.amount,
          note: data.note,
          updatedAt: ctx.now(),
          deletedAt: null,
          origin: ctx.origin,
        })
        .returning()
        .get();
    },

    update(id: string, patch: unknown): Checkpoint {
      const data = parseOrThrow(checkpointPatchSchema, patch);
      return runTx(db, (tx) => {
        liveCheckpoint(tx, id);
        const set: Partial<typeof balanceCheckpoints.$inferInsert> = {
          updatedAt: ctx.now(),
          origin: ctx.origin,
        };
        if (data.at !== undefined) set.at = normalizeVnInstant(data.at, "at");
        if (data.amount !== undefined) set.amount = data.amount;
        if (data.note !== undefined) set.note = data.note;
        return tx
          .update(balanceCheckpoints)
          .set(set)
          .where(eq(balanceCheckpoints.id, id))
          .returning()
          .get();
      });
    },

    softDelete(id: string): void {
      runTx(db, (tx) => {
        liveCheckpoint(tx, id);
        const now = ctx.now();
        tx.update(balanceCheckpoints)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(balanceCheckpoints.id, id))
          .run();
      });
    },

    /** Balance at `at` (default: now). */
    balance(at?: string): BalanceInfo {
      const t =
        at === undefined
          ? ctx.now()
          : normalizeVnInstant(parseOrThrow(occurredAtSchema, at), "at");
      return balanceAt(live(), createTxAggregate(db), t);
    },

    monthBalances(month: string): MonthBalances {
      const m = parseOrThrow(monthSchema, month);
      return monthBalances(live(), createTxAggregate(db), m, ctx.now());
    },
  };
}

export type CheckpointService = ReturnType<typeof createCheckpointService>;
