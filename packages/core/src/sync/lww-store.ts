/**
 * Shape of the SQLite access of one plain LWW table, used by
 * `local-store.ts` and `jar-plan-stores.ts` (kept apart so neither imports
 * the other in a cycle).
 */
import type { JarsDb, JarsTx } from "../db";
import type { LwwRecords, LwwTableKey } from "./lww-tables";

export type Reader = JarsDb | JarsTx;

/** SQLite access of one plain LWW table (records stored verbatim). */
export interface LwwStore<K extends LwwTableKey> {
  readAll(db: Reader): LwwRecords[K][];
  /** `updated_at` of the stored row, undefined when absent. */
  currentUpdatedAt(tx: JarsTx, id: string): string | undefined;
  insert(tx: JarsTx, r: LwwRecords[K]): void;
  update(tx: JarsTx, r: LwwRecords[K]): void;
  /**
   * Tables with a UNIQUE column besides the id (`jar_categories.category_id`,
   * `jar_overrides.transaction_id`): another local row holding the same
   * value under a different id, if any.
   */
  uniqueClash?(tx: JarsTx, r: LwwRecords[K]): LwwRecords[K] | undefined;
  /** Overwrite row `oldId` with `r` (id included): re-keys it. */
  rekey?(tx: JarsTx, oldId: string, r: LwwRecords[K]): void;
}
