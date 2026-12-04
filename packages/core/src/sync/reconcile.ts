/**
 * Pure full reconcile (sync-protocol §3, ADR 6). No DB, no fetch, no clock:
 * the caller passes `now`.
 *
 * Model: for every id we compute ONE final record (LWW, tie → remote, then
 * the category-merge fixups). Every op in the plan is then just the diff of
 * that final record against each side, so applying the plan to both sides
 * makes them identical for every id that is not skipped (MISSING_CATEGORY).
 */
import {
  categoryNameKey,
  normalizeCategoryName,
} from "../domain/category-name";
import { jarCategoryId } from "../domain/ids";
import { CATEGORY_NAME_MAX_LENGTH } from "../domain/schemas";
import {
  bumpedTimestamp,
  compareInstants,
  isValidInstant,
  sameInstant,
} from "./instant";
import {
  checkpointContentEqual,
  LWW_TABLE_KEYS,
  LWW_TABLES,
  type LwwLocalWrite,
  type LwwPerKey,
  type LwwRecords,
  type LwwTableDef,
  type LwwTableKey,
  mapLwwKeys,
} from "./lww-tables";
import { repointJarBills } from "./repoint-jar-bills";

import type {
  CategoryRecord,
  MalformedRemoteRow,
  ReconcileEntry,
  RemoteRow,
  SyncTable,
  TablePlan,
  TransactionRecord,
} from "./sync-types";

export type {
  CategoryRecord,
  CheckpointRecord,
  MalformedRemoteRow,
  RemoteRow,
  SyncTable,
  TablePlan,
  TransactionRecord,
} from "./sync-types";
export { checkpointContentEqual };

/** Rows of each plain LWW table; an omitted key = none (older callers / tests). */
export type LwwLocalInput = {
  readonly [K in LwwTableKey]?: readonly LwwRecords[K][];
};
export type LwwRemoteInput = {
  readonly [K in LwwTableKey]?: readonly RemoteRow<LwwRecords[K]>[];
};
/** Decoded remote rows of every plain LWW table (what the runner reads). */
export type LwwRemoteRows = LwwPerKey<"remoteRows">;

export interface ReconcileInput {
  /** ALL local rows, soft-deleted included. */
  local: LwwLocalInput & {
    categories: readonly CategoryRecord[];
    transactions: readonly TransactionRecord[];
  };
  remote: LwwRemoteInput & {
    categories: readonly RemoteRow<CategoryRecord>[];
    transactions: readonly RemoteRow<TransactionRecord>[];
    malformed?: readonly MalformedRemoteRow[];
  };
}

export interface ReconcileOptions {
  /** ISO instant used for merge fixups (`deleted_at` / bumped `updated_at`). */
  now: string;
}

export type CategoryFixupReason = "CATEGORY_MERGED_LOSER" | "CATEGORY_RENAMED";
export type TransactionFixupReason = "TRANSACTION_REPOINTED";
export type LocalFixupReason = CategoryFixupReason | TransactionFixupReason;

/**
 * A local write produced by the duplicate-name rule (content exists on
 * neither side).
 * `op` says whether the id already exists locally. The same final record is
 * also in the table's `pushAppend` / `pushUpdate`. Ids in `localFixups` never
 * appear in `pullInsert` / `pullUpdate`.
 */
export type LocalFixup =
  | {
      table: "categories";
      op: "insert" | "update";
      reason: CategoryFixupReason;
      record: CategoryRecord;
    }
  | {
      table: "transactions";
      op: "insert" | "update";
      reason: TransactionFixupReason;
      record: TransactionRecord;
    };

export type ConflictReason =
  | "TIE_DIFFERENT_CONTENT"
  | "MISSING_CATEGORY"
  | "DUPLICATE_CATEGORY_NAME_MERGED"
  | "DUPLICATE_CATEGORY_NAME_RENAMED"
  | "MALFORMED_REMOTE_ROW"
  | "DUPLICATE_REMOTE_ID";

export type SyncConflict =
  | {
      reason: "TIE_DIFFERENT_CONTENT";
      table: SyncTable;
      id: string;
      rowIndex: number;
    }
  | {
      reason: "MISSING_CATEGORY";
      table: "transactions";
      id: string;
      rowIndex: number;
      categoryId: string;
    }
  | {
      reason: "DUPLICATE_CATEGORY_NAME_MERGED";
      table: "categories";
      /** The loser (soft-deleted). Always the same `type` as the winner. */
      id: string;
      winnerId: string;
      nameKey: string;
      repointedTransactionIds: string[];
    }
  | {
      /** Same name key, different `type`: both kept, one renamed. */
      reason: "DUPLICATE_CATEGORY_NAME_RENAMED";
      table: "categories";
      /** = renamedId */
      id: string;
      keptId: string;
      renamedId: string;
      nameKey: string;
      newName: string;
    }
  | {
      reason: "MALFORMED_REMOTE_ROW";
      table: SyncTable;
      id: string | null;
      rowIndex: number;
      error: string;
      /** Row is overwritten with the local record (`pushUpdate`). */
      repaired: boolean;
    }
  | {
      reason: "DUPLICATE_REMOTE_ID";
      table: SyncTable;
      id: string;
      keptRowIndex: number;
      /** Row the runner may later blank; reconcile only reports it. */
      staleRowIndex: number;
    };

/**
 * One `TablePlan` per plain LWW table (`checkpoints`, `loans`,
 * `loanEntries` and the five jar tables): LWW + soft delete, no fixups
 * (ADR 17 / 19 / 20, `lww-tables.ts`).
 */
export type LwwPlans = LwwPerKey<"plan">;

export interface SyncPlan extends LwwPlans {
  categories: TablePlan<CategoryRecord>;
  transactions: TablePlan<TransactionRecord>;
  localFixups: LocalFixup[];
  conflicts: SyncConflict[];
}

// ---------------------------------------------------------------------------
// content equality (timestamps compared as instants)

export function categoryContentEqual(
  a: CategoryRecord,
  b: CategoryRecord,
): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.type === b.type &&
    a.icon === b.icon &&
    a.color === b.color &&
    a.sortOrder === b.sortOrder &&
    a.origin === b.origin &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function transactionContentEqual(
  a: TransactionRecord,
  b: TransactionRecord,
): boolean {
  return (
    a.id === b.id &&
    a.categoryId === b.categoryId &&
    a.amount === b.amount &&
    a.note === b.note &&
    a.origin === b.origin &&
    sameInstant(a.occurredAt, b.occurredAt) &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

// ---------------------------------------------------------------------------
// per-table resolution

type Entry<T, R extends LocalFixupReason = LocalFixupReason> = ReconcileEntry<
  T,
  R
>;

interface Rec {
  id: string;
  updatedAt: string;
}

/** What the malformed-row repair step needs from any table's entry. */
interface RepairTarget {
  readonly local: unknown;
  readonly remote: unknown;
  malformedRowIndex: number | undefined;
}

/** What the tie report needs from any table's entry. */
interface TieView {
  readonly id: string;
  readonly tie: boolean;
  readonly final: unknown;
  readonly remote: { rowIndex: number } | undefined;
}

/** Remote dedupe: keep greater `updated_at`, tie → smaller rowIndex. */
function dedupeRemote<T extends Rec>(
  table: SyncTable,
  rows: readonly RemoteRow<T>[],
  conflicts: SyncConflict[],
  malformed: MalformedRemoteRow[],
): Map<string, RemoteRow<T>> {
  const kept = new Map<string, RemoteRow<T>>();
  const sorted = [...rows].sort((a, b) => a.rowIndex - b.rowIndex);
  const stale: { id: string; row: RemoteRow<T> }[] = [];
  for (const row of sorted) {
    if (!isValidInstant(row.record.updatedAt)) {
      malformed.push({
        table,
        rowIndex: row.rowIndex,
        id: row.record.id,
        error: `invalid updated_at "${row.record.updatedAt}"`,
      });
      continue;
    }
    const prev = kept.get(row.record.id);
    if (prev === undefined) {
      kept.set(row.record.id, row);
    } else if (
      compareInstants(row.record.updatedAt, prev.record.updatedAt) > 0
    ) {
      kept.set(row.record.id, row);
      stale.push({ id: row.record.id, row: prev });
    } else {
      stale.push({ id: row.record.id, row });
    }
  }
  for (const s of stale) {
    const k = kept.get(s.id);
    if (k === undefined) continue;
    conflicts.push({
      reason: "DUPLICATE_REMOTE_ID",
      table,
      id: s.id,
      keptRowIndex: k.rowIndex,
      staleRowIndex: s.row.rowIndex,
    });
  }
  return kept;
}

function buildEntries<T extends Rec, R extends LocalFixupReason>(
  table: SyncTable,
  local: readonly T[],
  remoteRows: readonly RemoteRow<T>[],
  malformed: MalformedRemoteRow[],
  conflicts: SyncConflict[],
  equal: (a: T, b: T) => boolean,
): Map<string, Entry<T, R>> {
  const remote = dedupeRemote(table, remoteRows, conflicts, malformed);
  const entries = new Map<string, Entry<T, R>>();
  const add = (id: string): Entry<T, R> => {
    let e = entries.get(id);
    if (e === undefined) {
      e = {
        id,
        local: undefined,
        remote: undefined,
        malformedRowIndex: undefined,
        final: undefined,
        fixup: undefined,
        tie: false,
      };
      entries.set(id, e);
    }
    return e;
  };
  for (const l of local) add(l.id).local = l;
  for (const r of [...remote.values()].sort(
    (a, b) => a.rowIndex - b.rowIndex,
  )) {
    add(r.record.id).remote = r;
  }
  for (const e of entries.values()) {
    const { local: l, remote: r } = e;
    if (l !== undefined && r !== undefined) {
      const c = compareInstants(l.updatedAt, r.record.updatedAt);
      if (c > 0) e.final = l;
      else if (c < 0) e.final = r.record;
      else if (equal(l, r.record)) e.final = l;
      else {
        e.final = r.record;
        e.tie = true;
      }
    } else {
      e.final = l ?? r?.record;
    }
  }
  return entries;
}

function emptyTablePlan<T>(): TablePlan<T> {
  return { pushAppend: [], pushUpdate: [], pullInsert: [], pullUpdate: [] };
}

/** Diff the final record against both sides; fixups go to `onFixup`. */
function emit<T, R extends LocalFixupReason>(
  entries: Map<string, Entry<T, R>>,
  plan: TablePlan<T>,
  equal: (a: T, b: T) => boolean,
  onFixup: (record: T, op: "insert" | "update", reason: R) => void,
): void {
  for (const e of entries.values()) {
    const f = e.final;
    if (f === undefined) continue;
    // local side
    if (e.local === undefined || !equal(f, e.local)) {
      const op = e.local === undefined ? "insert" : "update";
      if (e.fixup !== undefined) onFixup(f, op, e.fixup);
      else if (op === "insert") plan.pullInsert.push(f);
      else plan.pullUpdate.push(f);
    }
    // remote side
    if (e.remote !== undefined) {
      if (!equal(f, e.remote.record)) {
        plan.pushUpdate.push({ rowIndex: e.remote.rowIndex, record: f });
      }
    } else if (e.malformedRowIndex !== undefined) {
      plan.pushUpdate.push({ rowIndex: e.malformedRowIndex, record: f });
    } else {
      plan.pushAppend.push(f);
    }
  }
}

const TYPE_SUFFIX = { income: "thu", expense: "chi" } as const;

/**
 * `<name> (thu)` / `<name> (chi)`, then ` 2`, ` 3`… until the name key is
 * free among live categories. The base is cut so the result fits
 * CATEGORY_NAME_MAX_LENGTH (otherwise the next pull would reject it).
 */
export function typedRename(
  name: string,
  type: CategoryRecord["type"],
  takenKeys: ReadonlySet<string>,
): string {
  for (let n = 1; ; n++) {
    const suffix = ` (${TYPE_SUFFIX[type]})${n === 1 ? "" : ` ${n}`}`;
    // length in UTF-16 units (as the schema measures), cut by code point
    let chars = [...name];
    while (chars.join("").length + suffix.length > CATEGORY_NAME_MAX_LENGTH) {
      chars = chars.slice(0, -1);
    }
    const base = chars.join("").trimEnd();
    const candidate = normalizeCategoryName(`${base}${suffix}`);
    if (!takenKeys.has(categoryNameKey(candidate))) return candidate;
  }
}

/**
 * Smaller id wins (lexicographic). Edit-stable: unlike `updated_at`, ids
 * never change, so two devices planning from different snapshots always
 * pick the same winner (never both tombstoned).
 */
function byIdAsc(a: CategoryRecord, b: CategoryRecord): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Step 5b of `reconcile` (merged / re-pointed categories, ADR 20).
 * `redirect` = soft-deleted category id → the live category its
 * transactions move to. Deterministic (rows visited in id order) and
 * idempotent (once moved, nothing points at a redirected id any more).
 * - `jar_categories`: a live row of a redirected category is soft-deleted;
 *   if the target has no live row, `jarCategoryId(target)` is written (new
 *   or revived) with the same jar. A live target row is kept as is.
 * - `income_rules.category_ids`: redirected ids replaced, deduped, sorted.
 * Every changed row gets a bumped `updated_at`, so it is pushed and stored
 * on this device (plain pull writes, no special local fixup).
 */
function repointJarTables(
  lww: LwwPerKey<"entries">,
  redirect: ReadonlyMap<string, string>,
  now: string,
): void {
  const jc = lww.jarCategories;
  const losers = [...jc.values()]
    .filter((e) => {
      const f = e.final;
      return (
        f !== undefined && f.deletedAt === null && redirect.has(f.categoryId)
      );
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const e of losers) {
    const f = e.final;
    const targetCat = f === undefined ? undefined : redirect.get(f.categoryId);
    if (f === undefined || targetCat === undefined) continue;
    const tid = jarCategoryId(targetCat);
    let te = jc.get(tid);
    if (te?.final === undefined || te.final.deletedAt !== null) {
      const prev = te?.final?.updatedAt;
      const at = bumpedTimestamp(
        now,
        prev === undefined ? [f.updatedAt] : [f.updatedAt, prev],
      );
      if (te === undefined) {
        te = {
          id: tid,
          local: undefined,
          remote: undefined,
          malformedRowIndex: undefined,
          final: undefined,
          fixup: undefined,
          tie: false,
        };
        jc.set(tid, te);
      }
      te.final = {
        id: tid,
        categoryId: targetCat,
        jarId: f.jarId,
        updatedAt: at,
        deletedAt: null,
        origin: f.origin,
      };
    }
    const at = bumpedTimestamp(now, [f.updatedAt]);
    e.final = { ...f, deletedAt: at, updatedAt: at };
  }
  for (const e of lww.incomeRules.values()) {
    const f = e.final;
    if (f === undefined || f.deletedAt !== null) continue;
    if (!f.categoryIds.some((id) => redirect.has(id))) continue;
    const ids = [
      ...new Set(f.categoryIds.map((id) => redirect.get(id) ?? id)),
    ].sort();
    const at = bumpedTimestamp(now, [f.updatedAt]);
    e.final = { ...f, categoryIds: ids, updatedAt: at };
  }
}

// ---------------------------------------------------------------------------

export function reconcile(
  input: ReconcileInput,
  options: ReconcileOptions,
): SyncPlan {
  const { now } = options;
  if (!isValidInstant(now)) throw new Error(`Invalid now: "${now}"`);
  const conflicts: SyncConflict[] = [];
  const malformed: MalformedRemoteRow[] = [...(input.remote.malformed ?? [])];

  // 1. categories first (foreign key), then transactions.
  const cats = buildEntries<CategoryRecord, CategoryFixupReason>(
    "categories",
    input.local.categories,
    input.remote.categories,
    malformed,
    conflicts,
    categoryContentEqual,
  );
  const txns = buildEntries<TransactionRecord, TransactionFixupReason>(
    "transactions",
    input.local.transactions,
    input.remote.transactions,
    malformed,
    conflicts,
    transactionContentEqual,
  );
  // plain LWW tables (checkpoints, loans, loan_entries, the five jar
  // tables): independent of categories / transactions and of each
  // other (no FK, no fixups), resolved after them in LWW_TABLE_KEYS order.
  function lwwEntries<K extends LwwTableKey>(
    key: K,
  ): Map<string, Entry<LwwRecords[K], never>> {
    const def: LwwTableDef<K> = LWW_TABLES[key];
    const localIn: LwwLocalInput = input.local;
    const remoteIn: LwwRemoteInput = input.remote;
    const local: readonly LwwRecords[K][] = localIn[key] ?? [];
    const remote: readonly RemoteRow<LwwRecords[K]>[] = remoteIn[key] ?? [];
    return buildEntries<LwwRecords[K], never>(
      def.table,
      local,
      remote,
      malformed,
      conflicts,
      (a, b) => def.contentEqual(a, b),
    );
  }
  const lww = mapLwwKeys("entries", lwwEntries);
  // (rows with an invalid updated_at were moved to `malformed` by dedupe)

  // 2. malformed rows: report; repair (overwrite) when the id is known
  //    locally and no valid remote row carries it.
  const byTable = new Map<SyncTable, ReadonlyMap<string, RepairTarget>>([
    ["categories", cats],
    ["transactions", txns],
  ]);
  for (const k of LWW_TABLE_KEYS) byTable.set(LWW_TABLES[k].table, lww[k]);
  for (const m of [...malformed].sort((a, b) => a.rowIndex - b.rowIndex)) {
    const e = m.id === null ? undefined : byTable.get(m.table)?.get(m.id);
    let repaired = false;
    if (
      e !== undefined &&
      e.remote === undefined &&
      e.malformedRowIndex === undefined &&
      e.local !== undefined
    ) {
      e.malformedRowIndex = m.rowIndex;
      repaired = true;
    }
    conflicts.push({
      reason: "MALFORMED_REMOTE_ROW",
      table: m.table,
      id: m.id,
      rowIndex: m.rowIndex,
      error: m.error,
      repaired,
    });
  }

  // 3. transactions whose winning remote version points to an unknown
  //    category: skip (keep both sides as they are).
  for (const e of txns.values()) {
    const f = e.final;
    if (f === undefined || e.remote === undefined || f !== e.remote.record) {
      continue;
    }
    if (e.local !== undefined && transactionContentEqual(f, e.local)) continue;
    if (!cats.has(f.categoryId)) {
      e.final = undefined;
      conflicts.push({
        reason: "MISSING_CATEGORY",
        table: "transactions",
        id: e.id,
        rowIndex: e.remote.rowIndex,
        categoryId: f.categoryId,
      });
    }
  }

  const tieSources: [SyncTable, ReadonlyMap<string, TieView>][] = [
    ["categories", cats],
    ["transactions", txns],
    ...LWW_TABLE_KEYS.map((k): [SyncTable, ReadonlyMap<string, TieView>] => [
      LWW_TABLES[k].table,
      lww[k],
    ]),
  ];
  for (const [table, entries] of tieSources) {
    for (const e of entries.values()) {
      if (e.tie && e.final !== undefined && e.remote !== undefined) {
        conflicts.push({
          reason: "TIE_DIFFERENT_CONTENT",
          table,
          id: e.id,
          rowIndex: e.remote.rowIndex,
        });
      }
    }
  }

  // 4. live categories sharing a name key (tombstones already applied:
  //    `final` is post-LWW, so deleted ones are excluded).
  //    - same type → merge into the smallest id (loser soft-deleted; its
  //      transactions are re-pointed by step 5);
  //    - different type → never merge (would flip the sign of money): the
  //      smallest id keeps the name, the other type's survivor is renamed
  //      "<name> (thu|chi)".
  //    Groups are processed in name-key order so rename suffixes are the
  //    same on every device.
  const groups = new Map<
    string,
    Entry<CategoryRecord, CategoryFixupReason>[]
  >();
  const takenKeys = new Set<string>();
  for (const e of cats.values()) {
    const f = e.final;
    if (f === undefined || f.deletedAt !== null) continue;
    const key = categoryNameKey(f.name);
    takenKeys.add(key);
    const g = groups.get(key);
    if (g === undefined) groups.set(key, [e]);
    else g.push(e);
  }
  const mergeConflicts: Extract<
    SyncConflict,
    { reason: "DUPLICATE_CATEGORY_NAME_MERGED" }
  >[] = [];
  const renameConflicts: SyncConflict[] = [];
  const finalOf = (e: Entry<CategoryRecord, CategoryFixupReason>) =>
    e.final as CategoryRecord;
  const sortedGroups = [...groups].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  for (const [key, group] of sortedGroups) {
    if (group.length < 2) continue;
    group.sort((a, b) => byIdAsc(finalOf(a), finalOf(b)));
    // one survivor per type: the smallest id of that type
    const survivors: Entry<CategoryRecord, CategoryFixupReason>[] = [];
    for (const e of group) {
      const f = finalOf(e);
      const survivor = survivors.find((s) => finalOf(s).type === f.type);
      if (survivor === undefined) {
        survivors.push(e);
        continue;
      }
      const winner = finalOf(survivor);
      const at = bumpedTimestamp(now, [f.updatedAt]);
      e.final = { ...f, deletedAt: at, updatedAt: at };
      e.fixup = "CATEGORY_MERGED_LOSER";
      mergeConflicts.push({
        reason: "DUPLICATE_CATEGORY_NAME_MERGED",
        table: "categories",
        id: f.id,
        winnerId: winner.id,
        nameKey: key,
        repointedTransactionIds: [],
      });
    }
    // survivors[0] (smallest id) keeps the name; others are renamed.
    const [kept, ...others] = survivors;
    if (kept === undefined) continue;
    for (const e of others) {
      const f = finalOf(e);
      const newName = typedRename(f.name, f.type, takenKeys);
      takenKeys.add(categoryNameKey(newName));
      const at = bumpedTimestamp(now, [f.updatedAt]);
      e.final = { ...f, name: newName, updatedAt: at };
      e.fixup = "CATEGORY_RENAMED";
      renameConflicts.push({
        reason: "DUPLICATE_CATEGORY_NAME_RENAMED",
        table: "categories",
        id: f.id,
        keptId: finalOf(kept).id,
        renamedId: f.id,
        nameKey: key,
        newName,
      });
    }
  }
  // 5. re-point (idempotent, every cycle, not only the merging one): a LIVE
  //    transaction whose category is soft-deleted moves to the one live
  //    category with the same name key AND type, if any. Catches
  //    transactions created offline on a category another device merged
  //    away. No such category → left alone (user-deleted category: old
  //    transactions keep showing its name, FR-12).
  const keyType = (c: CategoryRecord) => `${c.type}|${categoryNameKey(c.name)}`;
  const liveByKeyType = new Map<string, string>();
  for (const e of cats.values()) {
    const f = e.final;
    if (f === undefined || f.deletedAt !== null) continue;
    liveByKeyType.set(keyType(f), f.id);
  }
  const mergedThisCycle = new Map(mergeConflicts.map((c) => [c.id, c]));
  for (const e of txns.values()) {
    const f = e.final;
    if (f === undefined || f.deletedAt !== null) continue;
    const c = cats.get(f.categoryId)?.final;
    if (c === undefined || c.deletedAt === null) continue;
    const targetId = liveByKeyType.get(keyType(c));
    if (targetId === undefined) continue;
    mergedThisCycle.get(c.id)?.repointedTransactionIds.push(f.id);
    const at = bumpedTimestamp(now, [f.updatedAt]);
    e.final = { ...f, categoryId: targetId, updatedAt: at };
    e.fixup = "TRANSACTION_REPOINTED";
  }
  // 5b. same rule for the jar tables that name categories (ADR 20): a
  //     soft-deleted category with a live same-name same-type sibling
  //     hands its jar assignment and its income-rule membership over.
  const redirect = new Map<string, string>();
  for (const e of cats.values()) {
    const f = e.final;
    if (f === undefined || f.deletedAt === null) continue;
    const targetId = liveByKeyType.get(keyType(f));
    if (targetId !== undefined && targetId !== f.id)
      redirect.set(f.id, targetId);
  }
  if (redirect.size > 0) {
    repointJarTables(lww, redirect, now);
    repointJarBills(lww.jarBills, redirect, now);
  }
  conflicts.push(...mergeConflicts, ...renameConflicts);

  // 6. emit ops.
  const plan: SyncPlan = {
    ...mapLwwKeys(
      "plan",
      <K extends LwwTableKey>(): TablePlan<LwwRecords[K]> => emptyTablePlan(),
    ),
    categories: emptyTablePlan(),
    transactions: emptyTablePlan(),
    localFixups: [],
    conflicts,
  };
  emit(cats, plan.categories, categoryContentEqual, (record, op, reason) => {
    plan.localFixups.push({ table: "categories", op, reason, record });
  });
  emit(
    txns,
    plan.transactions,
    transactionContentEqual,
    (record, op, reason) => {
      plan.localFixups.push({ table: "transactions", op, reason, record });
    },
  );
  function emitLww<K extends LwwTableKey>(key: K): void {
    const def: LwwTableDef<K> = LWW_TABLES[key];
    const plans: LwwPlans = plan;
    const target: TablePlan<LwwRecords[K]> = plans[key];
    emit(
      lww[key],
      target,
      (a, b) => def.contentEqual(a, b),
      () => {
        throw new Error(`${def.table} has no fixups`);
      },
    );
  }
  for (const k of LWW_TABLE_KEYS) emitLww(k);
  return plan;
}

// ---------------------------------------------------------------------------
// helpers for the runner

export type LocalWrite =
  | { table: "categories"; op: "insert" | "update"; record: CategoryRecord }
  | {
      table: "transactions";
      op: "insert" | "update";
      record: TransactionRecord;
    }
  | LwwLocalWrite;

/**
 * Every local write of the plan in a safe order for SQLite constraints:
 * categories before transactions (FK), then the plain LWW tables in
 * `LWW_TABLE_KEYS` order (independent);
 * within categories, writes that end
 * soft-deleted first, then updates, then inserts (so a name is vacated
 * before it is reused under the live-name unique index).
 * Known limit: two live categories swapping names in one cycle still needs
 * a two-phase write in the runner.
 */
export function orderedLocalWrites(plan: SyncPlan): LocalWrite[] {
  const cats: LocalWrite[] = [
    ...plan.categories.pullUpdate.map(
      (record): LocalWrite => ({ table: "categories", op: "update", record }),
    ),
    ...plan.categories.pullInsert.map(
      (record): LocalWrite => ({ table: "categories", op: "insert", record }),
    ),
  ];
  const txns: LocalWrite[] = [
    ...plan.transactions.pullUpdate.map(
      (record): LocalWrite => ({ table: "transactions", op: "update", record }),
    ),
    ...plan.transactions.pullInsert.map(
      (record): LocalWrite => ({ table: "transactions", op: "insert", record }),
    ),
  ];
  for (const f of plan.localFixups) {
    if (f.table === "categories") {
      cats.push({ table: "categories", op: f.op, record: f.record });
    } else if (f.table === "transactions") {
      txns.push({ table: "transactions", op: f.op, record: f.record });
    }
  }
  const rank = (w: LocalWrite): number =>
    w.record.deletedAt !== null ? 0 : w.op === "update" ? 1 : 2;
  // stable sort keeps plan order inside a rank
  const sortedCats = cats
    .map((w, i) => ({ w, i }))
    .sort((a, b) => rank(a.w) - rank(b.w) || a.i - b.i)
    .map((x) => x.w);
  function lwwWrites<K extends LwwTableKey>(key: K): LwwLocalWrite<K>[] {
    const table = LWW_TABLES[key].table;
    const plans: LwwPlans = plan;
    const p: TablePlan<LwwRecords[K]> = plans[key];
    const write = (
      op: "insert" | "update",
      record: LwwRecords[K],
    ): LwwLocalWrite<K> => ({ table, op, record }) as LwwLocalWrite<K>;
    return [
      ...p.pullUpdate.map((r) => write("update", r)),
      ...p.pullInsert.map((r) => write("insert", r)),
    ];
  }
  const rest: LocalWrite[] = LWW_TABLE_KEYS.flatMap((k): LocalWrite[] =>
    lwwWrites(k),
  );
  return [...sortedCats, ...txns, ...rest];
}

/** Counts for `sync_log` / `SyncResult`. */
export function summarizePlan(plan: SyncPlan): {
  pulled: number;
  pushed: number;
  conflicts: number;
} {
  const t: TablePlan<unknown>[] = [
    plan.categories,
    plan.transactions,
    ...LWW_TABLE_KEYS.map((k): TablePlan<unknown> => plan[k]),
  ];
  let pulled = plan.localFixups.length;
  let pushed = 0;
  for (const p of t) {
    pulled += p.pullInsert.length + p.pullUpdate.length;
    pushed += p.pushAppend.length + p.pushUpdate.length;
  }
  return { pulled, pushed, conflicts: plan.conflicts.length };
}

/** True when the plan writes nothing on either side. */
export function isEmptyPlan(plan: SyncPlan): boolean {
  const s = summarizePlan(plan);
  return s.pulled === 0 && s.pushed === 0;
}
