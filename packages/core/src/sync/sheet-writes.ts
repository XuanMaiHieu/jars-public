/**
 * Sheet side of a sync cycle (task S-04): header check of the read, and the
 * requests that push a plan (one `batchUpdate` + one `append` per data tab).
 */
import type { SyncLogEntry } from "../domain/types";
import { SheetsError } from "../sheets/errors";
import { columnLetter } from "../sheets/google-sheets";
import type { CellValue, RangeUpdate, Row } from "../sheets/port";
import {
  CATEGORIES_TAB,
  type TabSpec,
  TRANSACTIONS_TAB,
} from "../sheets/specs";
import {
  buildDisplayLookup,
  type DisplayLookup,
  LWW_TABLE_KEYS,
  LWW_TABLES,
  type LwwPerKey,
  type LwwRecords,
  type LwwTableDef,
  type LwwTableKey,
  mapLwwKeys,
} from "./lww-tables";
import type {
  CategoryRecord,
  LwwPlans,
  SyncPlan,
  SyncTable,
  TablePlan,
  TransactionRecord,
} from "./reconcile";
import { encodeCategoryRow, encodeTransactionRow } from "./row-codec";

/** Throws `HEADER_MISMATCH` unless row 1 of the read equals the spec header. */
export function checkHeader(
  spec: TabSpec,
  firstRow: readonly CellValue[] | undefined,
): void {
  const got = firstRow ?? [];
  const same =
    got.length === spec.header.length &&
    spec.header.every((h, i) => got[i] === h);
  if (!same) {
    throw new SheetsError(
      "HEADER_MISMATCH",
      `Tab "${spec.title}" có header khác chuẩn. Mong đợi: [${spec.header.join(", ")}]; thực tế: [${got.join(", ")}]. Không tự sửa.`,
    );
  }
}

const SPEC_OF: ReadonlyMap<SyncTable, TabSpec> = new Map<SyncTable, TabSpec>([
  ["categories", CATEGORIES_TAB],
  ["transactions", TRANSACTIONS_TAB],
  ...LWW_TABLE_KEYS.map((k): [SyncTable, TabSpec] => [
    LWW_TABLES[k].table,
    LWW_TABLES[k].tab,
  ]),
]);

function specOf(table: SyncTable): TabSpec {
  const s = SPEC_OF.get(table);
  if (s === undefined) throw new Error(`no tab spec for ${table}`);
  return s;
}

const lastColumn = (table: SyncTable) =>
  columnLetter(specOf(table).header.length);

/** One full row, e.g. `transactions!A5:L5`. */
export function rowRange(table: SyncTable, rowIndex: number): string {
  return `${specOf(table).title}!A${rowIndex}:${lastColumn(table)}${rowIndex}`;
}

/**
 * Range for `values.append`, anchored at `lastRow` = the last non-empty row
 * of this cycle's read (= `values.length`, header row included).
 *
 * Google searches for a "table" starting at the range's first row and
 * inserts (INSERT_ROWS) right after that contiguous block. With `A:L` the
 * block starts at the header, so any gap (a blanked duplicate, cells the
 * owner cleared) would receive the new rows and shift every row below it,
 * breaking the row indexes another device read moments ago. Anchored at the
 * last row we saw, the block is that row plus anything appended after it
 * since (by the other device): we land after all of it, above nothing.
 * Assumed (FakeSheets models it; to confirm in the S-07 smoke test): if the
 * anchor row itself is empty by then (blanked this cycle), Google starts
 * the table at the first non-empty row below it, or writes at the anchor
 * when there is none.
 */
export function appendRange(table: SyncTable, lastRow: number): string {
  return `${specOf(table).title}!A${Math.max(1, lastRow)}:${lastColumn(table)}`;
}

/** Empty strings across every column: the row reads back as blank (skipped). */
export function blankRow(table: SyncTable): Row {
  return Array.from({ length: specOf(table).header.length }, () => "");
}

export interface SheetWrites {
  /**
   * One `batchUpdate`: categories' rows first, then transactions', then each
   * plain LWW table's (LWW_TABLE_KEYS order).
   */
  updates: RangeUpdate[];
  appendCategories: Row[];
  appendTransactions: Row[];
  /** One `append` per plain LWW tab (`checkpoints`, `loans`, `jars`, …). */
  appendLww: LwwPerKey<"sheetRows">;
  /** Stale duplicate rows blanked by `updates` (per table, 1-based). */
  blanked: { table: SyncTable; rowIndex: number }[];
}

/** Final record of every id after this cycle: base, then pulls, then pushes. */
export function finalRecords<T extends { id: string }>(
  base: readonly T[],
  plan: TablePlan<T>,
): Map<string, T> {
  const m = new Map(base.map((r) => [r.id, r]));
  for (const r of plan.pullUpdate) m.set(r.id, r);
  for (const r of plan.pullInsert) m.set(r.id, r);
  for (const r of plan.pushAppend) m.set(r.id, r);
  for (const u of plan.pushUpdate) m.set(u.record.id, u.record);
  return m;
}

/**
 * Display lookups from the cycle's final state: `local` = the snapshot the
 * plan was made from, `categories` = categories as they will be after the
 * cycle (fixups included). Only rows written this cycle use it: display
 * cells of untouched rows may stay stale (sync-protocol §2).
 */
export function finalDisplayLookup(
  plan: SyncPlan,
  local: {
    readonly loans: readonly LwwRecords["loans"][];
    readonly loanEntries: readonly LwwRecords["loanEntries"][];
    readonly jars: readonly LwwRecords["jars"][];
    readonly investments?: readonly LwwRecords["investments"][];
    readonly jarBills?: readonly LwwRecords["jarBills"][];
  },
  categories: ReadonlyMap<string, { id: string; name: string }>,
): DisplayLookup {
  return buildDisplayLookup({
    categories: categories.values(),
    jars: finalRecords(local.jars, plan.jars).values(),
    loans: finalRecords(local.loans, plan.loans).values(),
    loanEntries: finalRecords(local.loanEntries, plan.loanEntries).values(),
    investments: finalRecords(
      local.investments ?? [],
      plan.investments,
    ).values(),
    jarBills: finalRecords(local.jarBills ?? [], plan.jarBills).values(),
  });
}

/**
 * Encode the push side of `plan`.
 *
 * `finalCategories` = every category as it will be after this cycle (used
 * for the human columns B / D of the transactions tab); `lookup` = the same
 * for the display columns of the plain LWW tabs (default: nothing resolves).
 *
 * Stale duplicates (`DUPLICATE_REMOTE_ID`): reconcile keeps the newest row of
 * an id and reports the others; they are overwritten with empty strings
 * across the whole row (A:I / A:L), in the same `batchUpdate`. The row then
 * decodes as blank (ignored) and the duplicate is gone for every device.
 * A row that the same request also updates is never blanked.
 */
export function buildSheetWrites(
  plan: SyncPlan,
  finalCategories: ReadonlyMap<string, CategoryRecord>,
  lookup: DisplayLookup = buildDisplayLookup({}),
): SheetWrites {
  const display = (t: TransactionRecord) => {
    const c = finalCategories.get(t.categoryId);
    return c === undefined ? undefined : { name: c.name, type: c.type };
  };
  const plans: LwwPlans = plan;
  const blanked: SheetWrites["blanked"] = [];
  const updatedRows = new Map<SyncTable, Set<number>>([
    ["categories", new Set(plan.categories.pushUpdate.map((u) => u.rowIndex))],
    [
      "transactions",
      new Set(plan.transactions.pushUpdate.map((u) => u.rowIndex)),
    ],
    ...LWW_TABLE_KEYS.map((k): [SyncTable, Set<number>] => [
      LWW_TABLES[k].table,
      new Set(plans[k].pushUpdate.map((u) => u.rowIndex)),
    ]),
  ]);
  const seen = new Map<SyncTable, Set<number>>();
  for (const c of plan.conflicts) {
    if (c.reason !== "DUPLICATE_REMOTE_ID") continue;
    const r = c.staleRowIndex;
    const s = seen.get(c.table) ?? new Set<number>();
    seen.set(c.table, s);
    if (updatedRows.get(c.table)?.has(r) || s.has(r)) continue;
    s.add(r);
    blanked.push({ table: c.table, rowIndex: r });
  }
  const blanks = (table: SyncTable): RangeUpdate[] =>
    blanked
      .filter((b) => b.table === table)
      .sort((a, b) => a.rowIndex - b.rowIndex)
      .map((b) => ({
        range: rowRange(table, b.rowIndex),
        values: [blankRow(table)],
      }));

  const updates: RangeUpdate[] = [
    ...plan.categories.pushUpdate.map((u) => ({
      range: rowRange("categories", u.rowIndex),
      values: [encodeCategoryRow(u.record)],
    })),
    ...blanks("categories"),
    ...plan.transactions.pushUpdate.map((u) => ({
      range: rowRange("transactions", u.rowIndex),
      values: [encodeTransactionRow(u.record, display(u.record))],
    })),
    ...blanks("transactions"),
  ];

  function lwwUpdates<K extends LwwTableKey>(key: K): RangeUpdate[] {
    const def: LwwTableDef<K> = LWW_TABLES[key];
    const p: TablePlan<LwwRecords[K]> = plans[key];
    return [
      ...p.pushUpdate.map((u) => ({
        range: rowRange(def.table, u.rowIndex),
        values: [def.encode(u.record, lookup)],
      })),
      ...blanks(def.table),
    ];
  }
  for (const k of LWW_TABLE_KEYS) updates.push(...lwwUpdates(k));
  return {
    updates,
    appendCategories: plan.categories.pushAppend.map(encodeCategoryRow),
    appendTransactions: plan.transactions.pushAppend.map((t) =>
      encodeTransactionRow(t, display(t)),
    ),
    appendLww: mapLwwKeys("sheetRows", (key) => {
      const def = LWW_TABLES[key];
      const p: TablePlan<LwwRecords[typeof key]> = plans[key];
      return p.pushAppend.map((r) => def.encode(r, lookup));
    }),
    blanked,
  };
}

/** Row of the `sync_log` tab, in `SYNC_LOG_COLUMNS` order. */
export function encodeSyncLogRow(e: SyncLogEntry): Row {
  return [
    e.at,
    e.origin,
    e.deviceId,
    e.pulled,
    e.pushed,
    e.conflicts,
    e.durationMs,
    e.status,
    e.error ?? "",
  ];
}
