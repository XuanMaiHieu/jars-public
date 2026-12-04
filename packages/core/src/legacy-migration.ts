/**
 * One-time data migration (PRD-02 §2.2, ADR 17): the manual "Tháng cũ"
 * income category → balance checkpoints.
 *
 * For every LIVE transaction of the legacy category:
 *   1. checkpoint `id = uuidv5("checkpoint:" + tx.id, CHECKPOINT_MIGRATION_NAMESPACE)`,
 *      `at = occurred_at`, `amount = amount`, `note = tx.note`;
 *   2. the transaction is soft-deleted;
 * then the category is soft-deleted.
 *
 * Determinism (web and Android may both run it on their own copy):
 * - the checkpoint id, content, `origin` (= the transaction's) AND
 *   `updated_at` (= transaction `updated_at` + 1 ms) depend only on the
 *   source row, so two devices that migrate the same transaction produce
 *   the SAME record: no LWW conflict, and a later user edit of the
 *   checkpoint (stamped `now()`) always beats a late migration on another
 *   device;
 * - tombstones use `now()` (bumped past the row's `updated_at`), like any
 *   delete: both devices end soft-deleted whichever wins;
 * - a checkpoint id that already exists locally (any state) is never
 *   touched.
 *
 * The legacy category is recognised ONLY by its fixed importer id
 * (`LEGACY_THANG_CU_CATEGORY_ID`), never by name: a device that migrates
 * late (fresh Android install) must not delete a "Tháng cũ" category the
 * owner created by hand afterwards, then spread that through sync.
 *
 * Runs at most once per DB: flag `meta.migration_thang_cu_checkpoints`.
 * The flag is only written once the DB holds at least one category, so a
 * brand-new empty DB (fresh install) does not burn it before its first
 * sync.
 *
 * When it runs:
 * - at DB open, BEFORE the first sync cycle of the process (server:
 *   `openDatabase`; Android: `getNativeContext`);
 * - again after every sync cycle that pulled rows, until the flag is set
 *   (`withLegacyMigration`): an empty DB gets its data from the sheet,
 *   possibly not yet migrated if no other device ran the new build.
 */
import { balanceCheckpoints, categories, transactions } from "@jars/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { v5 as uuidv5 } from "uuid";
import { type JarsDb, runTx } from "./db";
import type { Origin } from "./domain/types";
import type { SyncRunner } from "./local-data-service";
import { bumpedTimestamp } from "./sync/instant";
import { getMeta, setMeta } from "./sync/local-store";
import { nowIso } from "./time";

/** Id of "Tháng cũ" created by the legacy importer (uuidv5 of IMPORT_NAMESPACE). */
export const LEGACY_THANG_CU_CATEGORY_ID =
  "dac3b800-b60e-5804-ae98-4eba6a6e26d3";
/** UUIDv5 namespace of migrated checkpoint ids. Never change it. */
export const CHECKPOINT_MIGRATION_NAMESPACE =
  "3b6f0c2a-9d41-4e8b-a7c5-1f20d4e6b893";
export const META_MIGRATION_THANG_CU = "migration_thang_cu_checkpoints";

export function migratedCheckpointId(transactionId: string): string {
  return uuidv5(`checkpoint:${transactionId}`, CHECKPOINT_MIGRATION_NAMESPACE);
}

export interface LegacyMigrationOptions {
  origin: Origin;
  /** ISO 8601 UTC clock (tombstones, flag). Default: real clock. */
  now?: () => string;
}

export interface LegacyMigrationResult {
  /** false = flag already set (nothing read or written). */
  ran: boolean;
  checkpointsCreated: number;
  transactionsDeleted: number;
  categoriesDeleted: number;
}

export function migrateLegacyThangCu(
  db: JarsDb,
  opts: LegacyMigrationOptions,
): LegacyMigrationResult {
  const now = opts.now ?? nowIso;
  return runTx(db, (tx) => {
    const none: LegacyMigrationResult = {
      ran: false,
      checkpointsCreated: 0,
      transactionsDeleted: 0,
      categoriesDeleted: 0,
    };
    if (getMeta(tx, META_MIGRATION_THANG_CU) !== null) return none;

    const allCats = tx.select().from(categories).all();
    if (allCats.length === 0) return none; // empty DB: wait for data

    const legacy = allCats.filter((c) => c.id === LEGACY_THANG_CU_CATEGORY_ID);
    const result: LegacyMigrationResult = { ...none, ran: true };
    const legacyIds = legacy.map((c) => c.id);
    const liveTxns =
      legacyIds.length === 0
        ? []
        : tx
            .select()
            .from(transactions)
            .where(
              and(
                inArray(transactions.categoryId, legacyIds),
                isNull(transactions.deletedAt),
              ),
            )
            .all();

    for (const t of liveTxns) {
      const id = migratedCheckpointId(t.id);
      const exists = tx
        .select({ id: balanceCheckpoints.id })
        .from(balanceCheckpoints)
        .where(eq(balanceCheckpoints.id, id))
        .get();
      if (exists === undefined) {
        tx.insert(balanceCheckpoints)
          .values({
            id,
            at: t.occurredAt,
            amount: t.amount,
            note: t.note,
            updatedAt: bumpedTimestamp(t.updatedAt, [t.updatedAt]),
            deletedAt: null,
            origin: t.origin,
          })
          .run();
        result.checkpointsCreated += 1;
      }
      const at = bumpedTimestamp(now(), [t.updatedAt]);
      tx.update(transactions)
        .set({ deletedAt: at, updatedAt: at, origin: opts.origin })
        .where(eq(transactions.id, t.id))
        .run();
      result.transactionsDeleted += 1;
    }

    for (const c of legacy) {
      if (c.deletedAt !== null) continue;
      const at = bumpedTimestamp(now(), [c.updatedAt]);
      tx.update(categories)
        .set({ deletedAt: at, updatedAt: at, origin: opts.origin })
        .where(eq(categories.id, c.id))
        .run();
      result.categoriesDeleted += 1;
    }

    setMeta(tx, META_MIGRATION_THANG_CU, now());
    return result;
  });
}

export interface WithLegacyMigrationOptions extends LegacyMigrationOptions {
  /** A failing migration never fails the sync result; it is reported here. */
  onError?: (e: unknown) => void;
  /** Called when a post-sync run changed local rows (UI refresh, logs). */
  onMigrated?: (r: LegacyMigrationResult) => void;
}

/**
 * Wraps a runner: after each successful cycle that pulled rows, runs
 * `migrateLegacyThangCu` until the DB is flagged (then never again; the
 * check is a single `meta` read until it is). Writes it makes are pushed by
 * the next cycle like any local edit.
 */
export function withLegacyMigration(
  runner: SyncRunner,
  db: JarsDb,
  opts: WithLegacyMigrationOptions,
): SyncRunner {
  let done = false;
  const after = (pulled: boolean) => {
    if (done || !pulled) return;
    try {
      if (getMeta(db, META_MIGRATION_THANG_CU) !== null) {
        done = true;
        return;
      }
      const r = migrateLegacyThangCu(db, opts);
      if (r.ran) {
        done = true;
        if (
          r.checkpointsCreated + r.transactionsDeleted + r.categoriesDeleted >
          0
        ) {
          opts.onMigrated?.(r);
        }
      }
    } catch (e) {
      opts.onError?.(e);
    }
  };
  return {
    async run(runOpts) {
      const result = await runner.run(runOpts);
      after(result.ok && result.skipped === undefined && result.pulled > 0);
      return result;
    },
    status: () => runner.status(),
  };
}
