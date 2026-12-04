import { categories, transactions } from "@jars/db";
import { and, asc, count, desc, eq, isNull } from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../db";
import { categoryNameKey } from "../domain/category-name";
import { JarsError } from "../domain/errors";
import { categoryInputSchema, categoryPatchSchema } from "../domain/schemas";
import type { Category, CategoryUsage } from "../domain/types";
import { parseOrThrow, type ServiceContext } from "./context";

type Reader = JarsDb | JarsTx;

function liveCategory(db: Reader, id: string): Category {
  const row = db
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
    .get();
  if (!row) {
    throw new JarsError("NOT_FOUND", `Category ${id} not found`);
  }
  return row;
}

function assertNameFree(db: Reader, name: string, exceptId?: string): void {
  const key = categoryNameKey(name);
  const live = db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(isNull(categories.deletedAt))
    .all();
  if (live.some((c) => c.id !== exceptId && categoryNameKey(c.name) === key)) {
    throw new JarsError("DUPLICATE_NAME", `Category name "${name}" exists`);
  }
}

export function createCategoryService(db: JarsDb, ctx: ServiceContext) {
  return {
    list(opts?: { includeDeleted?: boolean }): Category[] {
      const q = db.select().from(categories);
      const filtered = opts?.includeDeleted
        ? q
        : q.where(isNull(categories.deletedAt));
      return filtered
        .orderBy(
          asc(categories.type),
          asc(categories.sortOrder),
          asc(categories.name),
        )
        .all();
    },

    get(id: string): Category {
      return liveCategory(db, id);
    },

    /** Live transactions per category, all time, in one grouped query. */
    usage(): CategoryUsage[] {
      return db
        .select({ categoryId: transactions.categoryId, count: count() })
        .from(transactions)
        .where(isNull(transactions.deletedAt))
        .groupBy(transactions.categoryId)
        .orderBy(asc(transactions.categoryId))
        .all();
    },

    create(input: unknown): Category {
      const data = parseOrThrow(categoryInputSchema, input);
      return runTx(db, (tx) => {
        assertNameFree(tx, data.name);
        let sortOrder = data.sortOrder;
        if (sortOrder === undefined) {
          const last = tx
            .select({ sortOrder: categories.sortOrder })
            .from(categories)
            .where(
              and(eq(categories.type, data.type), isNull(categories.deletedAt)),
            )
            .orderBy(desc(categories.sortOrder))
            .limit(1)
            .get();
          sortOrder = last ? last.sortOrder + 1 : 0;
        }
        return tx
          .insert(categories)
          .values({
            id: ctx.newId(),
            name: data.name,
            type: data.type,
            icon: data.icon,
            color: data.color,
            sortOrder,
            updatedAt: ctx.now(),
            deletedAt: null,
            origin: ctx.origin,
          })
          .returning()
          .get();
      });
    },

    update(id: string, patch: unknown): Category {
      const data = parseOrThrow(categoryPatchSchema, patch);
      return runTx(db, (tx) => {
        const current = liveCategory(tx, id);
        if (data.name !== undefined) {
          assertNameFree(tx, data.name, id);
        }
        if (data.type !== undefined && data.type !== current.type) {
          const used = tx
            .select({ n: count() })
            .from(transactions)
            .where(
              and(
                eq(transactions.categoryId, id),
                isNull(transactions.deletedAt),
              ),
            )
            .get();
          if ((used?.n ?? 0) > 0) {
            throw new JarsError("CATEGORY_TYPE_LOCKED");
          }
        }
        const set: Partial<typeof categories.$inferInsert> = {
          updatedAt: ctx.now(),
          origin: ctx.origin,
        };
        if (data.name !== undefined) set.name = data.name;
        if (data.type !== undefined) set.type = data.type;
        if (data.icon !== undefined) set.icon = data.icon;
        if (data.color !== undefined) set.color = data.color;
        if (data.sortOrder !== undefined) set.sortOrder = data.sortOrder;
        return tx
          .update(categories)
          .set(set)
          .where(eq(categories.id, id))
          .returning()
          .get();
      });
    },

    /** Soft delete. Transactions keep pointing at it (FR-12). */
    softDelete(id: string): void {
      runTx(db, (tx) => {
        liveCategory(tx, id);
        const now = ctx.now();
        tx.update(categories)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(categories.id, id))
          .run();
      });
    },
  };
}

export type CategoryService = ReturnType<typeof createCategoryService>;
