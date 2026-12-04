/**
 * Local (SQLite) side of a sync cycle (task S-04): snapshot read, the atomic
 * apply of a plan's local writes, and the `meta` keys the runner owns.
 *
 * Writes here bypass the services on purpose: a pulled record must be
 * stored VERBATIM (its `updated_at` / `origin` decide LWW on the next
 * cycle); a service would restamp `updated_at = now()`.
 */
import {
  assetPrices,
  balanceCheckpoints,
  categories,
  type IncomeRuleRow,
  incomeRules,
  investmentEntries,
  investments,
  jarCategories,
  jarEntries,
  jarOverrides,
  jars,
  loanEntries,
  loans,
  meta,
  transactions,
} from "@jars/db";
import { and, eq, ne } from "drizzle-orm";
import type { JarsDb, JarsTx } from "../db";
import { categoryNameKey } from "../domain/category-name";
import {
  incomeRuleInputSchema,
  incomeRuleLinesJsonSchema,
  serializeIncomeRuleLines,
} from "../domain/schemas";
import { compareInstants } from "./instant";
import { JAR_PLAN_STORES } from "./jar-plan-stores";
import type { LwwStore, Reader } from "./lww-store";
import {
  type IncomeRuleRecord,
  isLwwWriteOf,
  LWW_TABLE_KEYS,
  LWW_TABLES,
  type LwwLocalWrite,
  type LwwPerKey,
  type LwwRecords,
  type LwwTableKey,
  lwwKeyOf,
  mapLwwKeys,
} from "./lww-tables";
import type {
  CategoryRecord,
  LocalWrite,
  SyncTable,
  TransactionRecord,
} from "./reconcile";

/** ALL rows of each plain LWW table, soft-deleted included. */
export type LwwSnapshot = LwwPerKey<"records">;

/** A local row that cannot become a sync record (left out of the snapshot). */
export interface InvalidLocalRow {
  table: SyncTable;
  id: string;
  error: string;
}

/** ALL local rows, soft-deleted included (reconcile input). */
export interface LocalSnapshot extends LwwSnapshot {
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
  /**
   * Local rows left out because they do not decode (corrupt JSON cell):
   * never pushed, never overwritten (a pull of the same id is skipped by
   * compare-and-set). Reported by the runner (`invalid_local_rows`).
   */
  invalidLocal?: InvalidLocalRow[];
}

const incomeRuleCategoryIdsSchema = incomeRuleInputSchema.shape.categoryIds;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * `income_rules` row → record, or why it cannot be one. Rows are written by
 * the service (validated) or by this store (decoded from the sheet), so the
 * JSON cells parse; a corrupt local cell is never turned into a guess (e.g.
 * `lines: []`) that would be pushed over the good copy on the sheet.
 */
export function incomeRuleRecordFromRow(
  row: IncomeRuleRow,
): { ok: true; record: IncomeRuleRecord } | { ok: false; error: string } {
  const lines = incomeRuleLinesJsonSchema.safeParse(row.lines);
  if (!lines.success) return { ok: false, error: "lines: invalid JSON lines" };
  const ids = incomeRuleCategoryIdsSchema.safeParse(parseJson(row.categoryIds));
  if (!ids.success)
    return { ok: false, error: "category_ids: not a JSON array of UUIDs" };
  return {
    ok: true,
    record: {
      ...row,
      categoryIds: ids.data,
      lines: lines.data,
      autoApply: row.autoApply === 1,
    },
  };
}

function readIncomeRules(db: Reader): {
  records: IncomeRuleRecord[];
  invalid: InvalidLocalRow[];
} {
  const records: IncomeRuleRecord[] = [];
  const invalid: InvalidLocalRow[] = [];
  for (const row of db.select().from(incomeRules).all()) {
    const r = incomeRuleRecordFromRow(row);
    if (r.ok) records.push(r.record);
    else invalid.push({ table: "income_rules", id: row.id, error: r.error });
  }
  return { records, invalid };
}

export function incomeRuleRecordToRow(r: IncomeRuleRecord): IncomeRuleRow {
  return {
    ...r,
    categoryIds: JSON.stringify(r.categoryIds),
    lines: serializeIncomeRuleLines(r.lines),
    autoApply: r.autoApply ? 1 : 0,
  };
}

const LWW_STORES: { readonly [K in LwwTableKey]: LwwStore<K> } = {
  checkpoints: {
    readAll: (db) => db.select().from(balanceCheckpoints).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: balanceCheckpoints.updatedAt })
        .from(balanceCheckpoints)
        .where(eq(balanceCheckpoints.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(balanceCheckpoints).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(balanceCheckpoints)
        .set(values)
        .where(eq(balanceCheckpoints.id, id))
        .run();
    },
  },
  loans: {
    readAll: (db) => db.select().from(loans).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: loans.updatedAt })
        .from(loans)
        .where(eq(loans.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(loans).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(loans).set(values).where(eq(loans.id, id)).run();
    },
  },
  loanEntries: {
    readAll: (db) => db.select().from(loanEntries).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: loanEntries.updatedAt })
        .from(loanEntries)
        .where(eq(loanEntries.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(loanEntries).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(loanEntries).set(values).where(eq(loanEntries.id, id)).run();
    },
  },
  jars: {
    readAll: (db) => db.select().from(jars).all(),
    currentUpdatedAt: (tx, id) =>
      tx.select({ u: jars.updatedAt }).from(jars).where(eq(jars.id, id)).get()
        ?.u,
    insert: (tx, r) => {
      tx.insert(jars).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(jars).set(values).where(eq(jars.id, id)).run();
    },
  },
  jarCategories: {
    readAll: (db) => db.select().from(jarCategories).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: jarCategories.updatedAt })
        .from(jarCategories)
        .where(eq(jarCategories.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(jarCategories).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(jarCategories)
        .set(values)
        .where(eq(jarCategories.id, id))
        .run();
    },
    uniqueClash: (tx, r) =>
      tx
        .select()
        .from(jarCategories)
        .where(
          and(
            eq(jarCategories.categoryId, r.categoryId),
            ne(jarCategories.id, r.id),
          ),
        )
        .get(),
    rekey: (tx, oldId, r) => {
      tx.update(jarCategories).set(r).where(eq(jarCategories.id, oldId)).run();
    },
  },
  jarEntries: {
    readAll: (db) => db.select().from(jarEntries).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: jarEntries.updatedAt })
        .from(jarEntries)
        .where(eq(jarEntries.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(jarEntries).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(jarEntries).set(values).where(eq(jarEntries.id, id)).run();
    },
  },
  incomeRules: {
    readAll: (db) => readIncomeRules(db).records,
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: incomeRules.updatedAt })
        .from(incomeRules)
        .where(eq(incomeRules.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(incomeRules).values(incomeRuleRecordToRow(r)).run();
    },
    update: (tx, r) => {
      const { id, ...values } = incomeRuleRecordToRow(r);
      tx.update(incomeRules).set(values).where(eq(incomeRules.id, id)).run();
    },
  },
  jarOverrides: {
    readAll: (db) => db.select().from(jarOverrides).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: jarOverrides.updatedAt })
        .from(jarOverrides)
        .where(eq(jarOverrides.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(jarOverrides).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(jarOverrides).set(values).where(eq(jarOverrides.id, id)).run();
    },
    uniqueClash: (tx, r) =>
      tx
        .select()
        .from(jarOverrides)
        .where(
          and(
            eq(jarOverrides.transactionId, r.transactionId),
            ne(jarOverrides.id, r.id),
          ),
        )
        .get(),
    rekey: (tx, oldId, r) => {
      tx.update(jarOverrides).set(r).where(eq(jarOverrides.id, oldId)).run();
    },
  },
  investments: {
    readAll: (db) => db.select().from(investments).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: investments.updatedAt })
        .from(investments)
        .where(eq(investments.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(investments).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(investments).set(values).where(eq(investments.id, id)).run();
    },
  },
  investmentEntries: {
    readAll: (db) => db.select().from(investmentEntries).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: investmentEntries.updatedAt })
        .from(investmentEntries)
        .where(eq(investmentEntries.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(investmentEntries).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(investmentEntries)
        .set(values)
        .where(eq(investmentEntries.id, id))
        .run();
    },
  },
  assetPrices: {
    readAll: (db) => db.select().from(assetPrices).all(),
    currentUpdatedAt: (tx, id) =>
      tx
        .select({ u: assetPrices.updatedAt })
        .from(assetPrices)
        .where(eq(assetPrices.id, id))
        .get()?.u,
    insert: (tx, r) => {
      tx.insert(assetPrices).values(r).run();
    },
    update: (tx, { id, ...values }) => {
      tx.update(assetPrices).set(values).where(eq(assetPrices.id, id)).run();
    },
  },
  ...JAR_PLAN_STORES,
};

export function readLocalSnapshot(db: Reader): LocalSnapshot {
  const invalid = readIncomeRules(db).invalid;
  return {
    categories: db.select().from(categories).all(),
    transactions: db.select().from(transactions).all(),
    ...mapLwwKeys("records", (k) => LWW_STORES[k].readAll(db)),
    ...(invalid.length === 0 ? {} : { invalidLocal: invalid }),
  };
}

/**
 * One plain LWW write; false = not applied (reported as skipped).
 * UNIQUE guard (`uniqueClash`): another local row holds the same category /
 * transaction under a non-deterministic id (written before ADR 20 ids, or
 * by hand). Inserting would fail the whole apply, and a soft delete does
 * not free a UNIQUE value, so on insert that row is RE-KEYED to the
 * deterministic id, keeping the newer content (LWW). An update that would
 * clash (both ids present locally) is skipped instead.
 */
function writeLww<K extends LwwTableKey>(
  tx: JarsTx,
  key: K,
  w: LwwLocalWrite<K>,
): boolean {
  const store: LwwStore<K> = LWW_STORES[key];
  const record = w.record as LwwRecords[K];
  const clash = store.uniqueClash?.(tx, record);
  if (clash !== undefined) {
    if (w.op === "update" || store.rekey === undefined) return false;
    const keep: LwwRecords[K] =
      compareInstants(clash.updatedAt, record.updatedAt) > 0
        ? { ...clash, id: record.id }
        : record;
    store.rekey(tx, clash.id, keep);
    return true;
  }
  if (w.op === "insert") store.insert(tx, record);
  else store.update(tx, record);
  return true;
}

export interface ApplyResult {
  applied: number;
  /**
   * Writes dropped because the row changed locally after the snapshot was
   * read (a user edit while the sheet requests were in flight). That edit
   * has a newer `updated_at`, so the next cycle pushes it: nothing is lost.
   */
  skipped: LocalWrite[];
}

/**
 * Temporary name for phase 1 of the category write. Contains the id (unique)
 * and a control character no validated name can contain, so it can never
 * collide with a real live name.
 */
export function temporaryCategoryName(id: string): string {
  return `\u0001sync:${id}`;
}

/**
 * Apply `writes` (in `orderedLocalWrites` order) inside the caller's
 * transaction. Must be called from a synchronous `runTx` callback.
 *
 * - Compare-and-set against `snapshot`: an `update` is applied only if the
 *   row still has the `updated_at` reconcile saw; an `insert` only if the id
 *   is still absent. Otherwise the write is skipped (see `ApplyResult`).
 * - Two-phase category names: SQLite checks the live-name unique index per
 *   statement, so two categories swapping (or rotating) names in one cycle
 *   would fail half way. Phase 1 parks every live category whose name is
 *   about to change on `temporaryCategoryName(id)`; phase 2 writes the final
 *   records.
 * - Name guard: reconcile makes the final live names unique, but a write
 *   skipped by compare-and-set can leave a row holding a name that another
 *   write wants (A "Cafe"→"Coffee" skipped because the user edited A's icon,
 *   B "Tea"→"Cafe" pulled). Before writing, the final live names are
 *   simulated (by `categoryNameKey`) and every category write that would
 *   share a name with another live category is skipped too (repeated until
 *   stable), and so is any transaction write whose category would then be
 *   missing. The rest of the cycle applies; the next cycle reconciles the
 *   skipped ids. Never a unique-index failure that rolls back everything.
 */
export function applyLocalWrites(
  tx: JarsTx,
  writes: readonly LocalWrite[],
  snapshot: LocalSnapshot,
): ApplyResult {
  const snapByTable = new Map<SyncTable, Map<string, string>>();
  const index = (
    table: SyncTable,
    rows: readonly { id: string; updatedAt: string }[],
  ) => snapByTable.set(table, new Map(rows.map((r) => [r.id, r.updatedAt])));
  index("categories", snapshot.categories);
  index("transactions", snapshot.transactions);
  for (const k of LWW_TABLE_KEYS) index(LWW_TABLES[k].table, snapshot[k]);
  const skipped: LocalWrite[] = [];

  const current = (
    w: LocalWrite,
  ):
    | { updatedAt: string; name: string | null; deletedAt: string | null }
    | undefined => {
    if (w.table === "categories") {
      return tx
        .select({
          updatedAt: categories.updatedAt,
          name: categories.name,
          deletedAt: categories.deletedAt,
        })
        .from(categories)
        .where(eq(categories.id, w.record.id))
        .get();
    }
    const key = lwwKeyOf(w.table);
    if (key !== undefined) {
      const u = LWW_STORES[key].currentUpdatedAt(tx, w.record.id);
      // name / deletedAt only matter for categories (two-phase names)
      return u === undefined
        ? undefined
        : { updatedAt: u, name: null, deletedAt: null };
    }
    const t = tx
      .select({
        updatedAt: transactions.updatedAt,
        deletedAt: transactions.deletedAt,
      })
      .from(transactions)
      .where(eq(transactions.id, w.record.id))
      .get();
    return t === undefined ? undefined : { ...t, name: null };
  };

  // Decide every write against the state BEFORE this transaction changes it.
  const accepted: LocalWrite[] = [];
  const parkIds: string[] = [];
  for (const w of writes) {
    const cur = current(w);
    const snap = snapByTable.get(w.table)?.get(w.record.id);
    const ok =
      w.op === "insert"
        ? cur === undefined
        : cur !== undefined && snap !== undefined && cur.updatedAt === snap;
    if (!ok) {
      skipped.push(w);
      continue;
    }
    accepted.push(w);
    if (
      w.table === "categories" &&
      w.op === "update" &&
      cur !== undefined &&
      cur.deletedAt === null &&
      cur.name !== w.record.name
    ) {
      parkIds.push(w.record.id);
    }
  }

  // name guard (see above): drop category writes that would collide
  const dropped = new Set<LocalWrite>();
  const all = tx
    .select({
      id: categories.id,
      name: categories.name,
      deletedAt: categories.deletedAt,
    })
    .from(categories)
    .all();
  const liveNow = new Map(
    all.filter((c) => c.deletedAt === null).map((c) => [c.id, c.name]),
  );
  for (;;) {
    const finalLive = new Map(liveNow);
    const byId = new Map<string, LocalWrite>();
    for (const w of accepted) {
      if (w.table !== "categories" || dropped.has(w)) continue;
      byId.set(w.record.id, w);
      if (w.record.deletedAt === null)
        finalLive.set(w.record.id, w.record.name);
      else finalLive.delete(w.record.id);
    }
    const holders = new Map<string, string[]>();
    for (const [id, name] of finalLive) {
      const k = categoryNameKey(name);
      holders.set(k, [...(holders.get(k) ?? []), id]);
    }
    let changed = false;
    for (const ids of holders.values()) {
      if (ids.length < 2) continue;
      for (const id of ids) {
        const w = byId.get(id);
        if (w !== undefined && w.record.deletedAt === null) {
          dropped.add(w);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  const knownCats = new Set(all.map((c) => c.id));
  for (const w of accepted) {
    if (w.table === "categories" && w.op === "insert" && !dropped.has(w)) {
      knownCats.add(w.record.id);
    }
  }
  for (const w of accepted) {
    if (w.table === "transactions" && !knownCats.has(w.record.categoryId)) {
      dropped.add(w);
    }
  }
  if (dropped.size > 0) {
    skipped.push(...accepted.filter((w) => dropped.has(w)));
    const keep = accepted.filter((w) => !dropped.has(w));
    accepted.length = 0;
    accepted.push(...keep);
  }

  // phase 1: vacate names that are about to change
  for (const id of parkIds.filter((id) =>
    accepted.some((w) => w.table === "categories" && w.record.id === id),
  )) {
    tx.update(categories)
      .set({ name: temporaryCategoryName(id) })
      .where(eq(categories.id, id))
      .run();
  }

  // phase 2: final records, verbatim
  const notApplied: LocalWrite[] = [];
  for (const w of accepted) {
    if (w.table === "categories") {
      const r = w.record;
      const values = {
        name: r.name,
        type: r.type,
        icon: r.icon,
        color: r.color,
        sortOrder: r.sortOrder,
        updatedAt: r.updatedAt,
        deletedAt: r.deletedAt,
        origin: r.origin,
      };
      if (w.op === "insert") {
        tx.insert(categories)
          .values({ id: r.id, ...values })
          .run();
      } else {
        tx.update(categories).set(values).where(eq(categories.id, r.id)).run();
      }
    } else if (w.table === "transactions") {
      const r = w.record;
      const values = {
        occurredAt: r.occurredAt,
        categoryId: r.categoryId,
        amount: r.amount,
        note: r.note,
        updatedAt: r.updatedAt,
        deletedAt: r.deletedAt,
        origin: r.origin,
      };
      if (w.op === "insert") {
        tx.insert(transactions)
          .values({ id: r.id, ...values })
          .run();
      } else {
        tx.update(transactions)
          .set(values)
          .where(eq(transactions.id, r.id))
          .run();
      }
    } else {
      for (const k of LWW_TABLE_KEYS) {
        if (isLwwWriteOf(w, k) && !writeLww(tx, k, w)) notApplied.push(w);
      }
    }
  }
  skipped.push(...notApplied);
  return { applied: accepted.length - notApplied.length, skipped };
}

// ---------------------------------------------------------------------------
// meta (local only, never synced)

export const META_DEVICE_ID = "device_id";
export const META_LAST_SYNC_AT = "last_sync_at";
export const META_LAST_SYNC_STATUS = "last_sync_status";
export const META_LAST_ERROR = "last_error";
export const META_LAST_ERROR_CODE = "last_error_code";
/** Halt after a non-retryable error ("" = none): code + Vietnamese reason. */
export const META_SYNC_BLOCKED_CODE = "sync_blocked_code";
export const META_SYNC_BLOCKED_REASON = "sync_blocked_reason";
/** Backoff: ISO instant before which automatic runs are skipped ("" = none). */
export const META_SYNC_NEXT_ALLOWED_AT = "sync_next_allowed_at";
/** Consecutive retryable failures (position in the backoff schedule). */
export const META_SYNC_FAILURES = "sync_failures";

export function getMeta(db: Reader, key: string): string | null {
  const row = db
    .select({ value: meta.value })
    .from(meta)
    .where(eq(meta.key, key))
    .get();
  return row?.value ?? null;
}

export function setMeta(db: Reader, key: string, value: string): void {
  db.insert(meta)
    .values({ key, value })
    .onConflictDoUpdate({ target: meta.key, set: { value } })
    .run();
}

/**
 * The device id stored in `meta`. If absent, stores `preferred` when given,
 * else a freshly generated id. Once stored it never changes.
 */
export function ensureDeviceId(
  db: JarsDb,
  newId: () => string,
  preferred?: string,
): string {
  const existing = getMeta(db, META_DEVICE_ID);
  if (existing !== null) return existing;
  const id = preferred ?? newId();
  setMeta(db, META_DEVICE_ID, id);
  return id;
}
