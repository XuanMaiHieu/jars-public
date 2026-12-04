/**
 * Step 5b of `reconcile` for `jar_bills` (ADR 24): a live bill whose
 * `category_id` is a soft-deleted category merged into a live same-name
 * same-type one (`redirect`: loser id → winner id) now points at the
 * winner. Bumped `updated_at` → pushed and stored like any pulled row.
 * Deterministic and idempotent (once moved, nothing points at a loser).
 */
import { bumpedTimestamp } from "./instant";
import type { JarBillRecord } from "./jar-plan-codecs";
import type { ReconcileEntry } from "./sync-types";

export function repointJarBills(
  bills: Map<string, ReconcileEntry<JarBillRecord, never>>,
  redirect: ReadonlyMap<string, string>,
  now: string,
): void {
  for (const e of bills.values()) {
    const f = e.final;
    if (f === undefined || f.deletedAt !== null || f.categoryId === null) {
      continue;
    }
    const target = redirect.get(f.categoryId);
    if (target === undefined) continue;
    const at = bumpedTimestamp(now, [f.updatedAt]);
    e.final = { ...f, categoryId: target, updatedAt: at };
  }
}
