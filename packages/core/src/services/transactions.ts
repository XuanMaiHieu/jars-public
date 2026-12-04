import { categories, transactions } from "@jars/db";
import { and, desc, eq, gte, isNull, lt, sum } from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../db";
import { JarsError } from "../domain/errors";
import {
  monthSchema,
  transactionInputSchema,
  transactionPatchSchema,
} from "../domain/schemas";
import type {
  MonthSummary,
  Transaction,
  TransactionListItem,
} from "../domain/types";
import { bumpedTimestamp } from "../sync/instant";
import { monthRange, toVnIso } from "../time";
import {
  normalizeVnInstant,
  parseOrThrow,
  type ServiceContext,
} from "./context";
import {
  earlierAllocateDeletedAt,
  onIncomeTransactionOccurredAtUpdated,
  onIncomeTransactionRestored,
  onIncomeTransactionSoftDeleted,
} from "./jars";

export type { TransactionListItem };

type Reader = JarsDb | JarsTx;

function assertLiveCategory(
  db: Reader,
  id: string,
): { type: "income" | "expense" } {
  const row = db
    .select({ id: categories.id, type: categories.type })
    .from(categories)
    .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
    .get();
  if (!row) {
    throw new JarsError("NOT_FOUND", `Category ${id} not found`);
  }
  return { type: row.type };
}

function liveTransaction(db: Reader, id: string): Transaction {
  const row = db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
    .get();
  if (!row) {
    throw new JarsError("NOT_FOUND", `Transaction ${id} not found`);
  }
  return row;
}

export function createTransactionService(db: JarsDb, ctx: ServiceContext) {
  const inMonth = (month: string) => {
    const { start, end } = monthRange(month);
    return and(
      isNull(transactions.deletedAt),
      gte(transactions.occurredAt, start),
      lt(transactions.occurredAt, end),
    );
  };

  return {
    /** Newest first. Uses string comparison: stored values are all `+07:00`. */
    listByMonth(month: string): TransactionListItem[] {
      const m = parseOrThrow(monthSchema, month);
      return db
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
        })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .where(inMonth(m))
        .orderBy(desc(transactions.occurredAt), desc(transactions.updatedAt))
        .all()
        .map(
          ({
            categoryName,
            categoryType,
            categoryIcon,
            categoryColor,
            ...t
          }) => ({
            ...t,
            category: {
              name: categoryName,
              type: categoryType,
              icon: categoryIcon,
              color: categoryColor,
            },
          }),
        );
    },

    /** Income / expense only; the balance fields come from checkpoints. */
    monthSummary(
      month: string,
    ): Pick<MonthSummary, "income" | "expense" | "balance"> {
      const m = parseOrThrow(monthSchema, month);
      const rows = db
        .select({ type: categories.type, total: sum(transactions.amount) })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .where(inMonth(m))
        .groupBy(categories.type)
        .all();
      let income = 0;
      let expense = 0;
      for (const r of rows) {
        const total = Number(r.total ?? 0);
        if (r.type === "income") income = total;
        else expense = total;
      }
      return { income, expense, balance: income - expense };
    },

    get(id: string): Transaction {
      return liveTransaction(db, id);
    },

    create(input: unknown): Transaction {
      const data = parseOrThrow(transactionInputSchema, input);
      const occurredAt = normalizeVnInstant(data.occurredAt, "occurredAt");
      return runTx(db, (tx) => {
        assertLiveCategory(tx, data.categoryId);
        return tx
          .insert(transactions)
          .values({
            id: ctx.newId(),
            occurredAt,
            categoryId: data.categoryId,
            amount: data.amount,
            note: data.note,
            updatedAt: ctx.now(),
            deletedAt: null,
            origin: ctx.origin,
          })
          .returning()
          .get();
      });
    },

    update(id: string, patch: unknown): Transaction {
      const data = parseOrThrow(transactionPatchSchema, patch);
      return runTx(db, (tx) => {
        const cur = liveTransaction(tx, id);
        const stamp = ctx.now();
        const set: Partial<typeof transactions.$inferInsert> = {
          updatedAt: stamp,
          origin: ctx.origin,
        };
        const nextOccurredAt =
          data.occurredAt !== undefined
            ? normalizeVnInstant(data.occurredAt, "occurredAt")
            : undefined;
        const amountChanged =
          data.amount !== undefined && data.amount !== cur.amount;
        const categoryChanged =
          data.categoryId !== undefined && data.categoryId !== cur.categoryId;
        const occurredAtChanged =
          nextOccurredAt !== undefined && nextOccurredAt !== cur.occurredAt;

        if (nextOccurredAt !== undefined) {
          set.occurredAt = nextOccurredAt;
        }
        if (data.categoryId !== undefined) {
          assertLiveCategory(tx, data.categoryId);
          set.categoryId = data.categoryId;
        }
        if (data.amount !== undefined) set.amount = data.amount;
        if (data.note !== undefined) set.note = data.note;

        if (amountChanged || categoryChanged) {
          onIncomeTransactionSoftDeleted(
            tx,
            id,
            stamp,
            ctx.origin,
            toVnIso(stamp),
          );
        } else if (occurredAtChanged && nextOccurredAt !== undefined) {
          onIncomeTransactionOccurredAtUpdated(
            tx,
            id,
            nextOccurredAt,
            stamp,
            ctx.origin,
            toVnIso(stamp),
          );
        }

        return tx
          .update(transactions)
          .set(set)
          .where(eq(transactions.id, id))
          .returning()
          .get();
      });
    },

    /**
     * Undo of `softDelete`. A restore is a plain write (`deleted_at = null`,
     * new `updated_at`), so LWW sync lets it beat the tombstone.
     * Already live: returned as is (no `updated_at` bump, nothing to sync).
     * Category soft-deleted meanwhile: restored anyway (FR-12 shows deleted
     * category names; refusing would make a fresh Undo fail for no gain).
     */
    restore(id: string): Transaction {
      return runTx(db, (tx) => {
        const row = tx
          .select()
          .from(transactions)
          .where(eq(transactions.id, id))
          .get();
        if (!row) {
          throw new JarsError("NOT_FOUND", `Transaction ${id} not found`);
        }
        if (row.deletedAt === null) return row;
        const now = bumpedTimestamp(ctx.now(), [row.deletedAt]);
        onIncomeTransactionRestored(
          tx,
          id,
          row.deletedAt,
          now,
          ctx.origin,
          toVnIso(now),
        );
        return tx
          .update(transactions)
          .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
          .where(eq(transactions.id, id))
          .returning()
          .get();
      });
    },

    softDelete(id: string): void {
      runTx(db, (tx) => {
        liveTransaction(tx, id);
        const now = bumpedTimestamp(
          ctx.now(),
          earlierAllocateDeletedAt(tx, id),
        );
        tx.update(transactions)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(transactions.id, id))
          .run();
        onIncomeTransactionSoftDeleted(tx, id, now, ctx.origin, toVnIso(now));
      });
    },
  };
}

export type TransactionService = ReturnType<typeof createTransactionService>;
