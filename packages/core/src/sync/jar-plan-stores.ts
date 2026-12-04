/**
 * SQLite access of the bill / goal-cycle tables (ADR 24 / 25) for the sync
 * local store, spread into `LWW_STORES` (`local-store.ts`). Records are
 * stored verbatim; no UNIQUE besides the id (ids are deterministic).
 */
import { goalCycleMarks, jarBillMarks, jarBills } from "@jars/db";
import { eq } from "drizzle-orm";
import type { JarPlanTableKey } from "./jar-plan-tables";
import type { LwwStore } from "./lww-store";

export const JAR_PLAN_STORES: {
  readonly [K in JarPlanTableKey]: LwwStore<K>;
} = {
  jarBills: {
    readAll: (db) => db.select().from(jarBills).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: jarBills.updatedAt })
        .from(jarBills)
        .where(eq(jarBills.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(jarBills).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(jarBills).set(values).where(eq(jarBills.id, id)).run();
    },
  },
  jarBillMarks: {
    readAll: (db) => db.select().from(jarBillMarks).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: jarBillMarks.updatedAt })
        .from(jarBillMarks)
        .where(eq(jarBillMarks.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(jarBillMarks).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(jarBillMarks).set(values).where(eq(jarBillMarks.id, id)).run();
    },
  },
  goalCycleMarks: {
    readAll: (db) => db.select().from(goalCycleMarks).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: goalCycleMarks.updatedAt })
        .from(goalCycleMarks)
        .where(eq(goalCycleMarks.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(goalCycleMarks).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(goalCycleMarks)
        .set(values)
        .where(eq(goalCycleMarks.id, id))
        .run();
    },
  },
};
