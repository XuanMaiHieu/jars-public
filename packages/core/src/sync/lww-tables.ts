/**
 * "Plain LWW" synced tables (sync-protocol §2, ADR 17 / 19 / 20):
 * `balance_checkpoints`, `loans`, `loan_entries`, `jars`,
 * `jar_categories`, `jar_entries`, `income_rules`, `jar_overrides`,
 * `investments`, `investment_entries`, `asset_prices` (ADR 21),
 * `jar_bills`, `jar_bill_marks`, `goal_cycle_marks` (ADR 24 / 25).
 * (`budgets` / `budget_amounts`, ADR 18, are no longer synced: PRD-04 v2
 * §11 Q1. Their tables stay in SQLite, their tabs are left untouched.)
 *
 * Every one of them follows the same rules, so they share ONE description
 * (`LWW_TABLES`) used by reconcile, the sheet writes, the runner and the
 * local store:
 * - LWW per row on `updated_at` (tie → remote), soft delete only;
 * - no foreign key, no fixup: rows may arrive in any order (an entry before
 *   its loan or jar, a category assignment before its jar) and are stored
 *   verbatim;
 * - a tab = a few display columns on the left (written, never read) + the
 *   machine columns in `*_SYNC_COLUMNS` order; a row whose machine columns
 *   do not decode is `MALFORMED_REMOTE_ROW` (never blocks the cycle).
 *
 * Display columns of the ADR 19 / 20 tabs are looked up in the cycle's final
 * state (loan person, outstanding, jar / category names…). They are written
 * only when THEIR row is appended / updated, like `transactions`, so they
 * may be stale until that row is written again (e.g. "Còn nợ" after a new
 * repayment, "Hũ" after a jar rename). The app never reads them.
 */
import {
  LOAN_DIRECTIONS,
  LOAN_ENTRY_KINDS,
  LOAN_ENTRY_SYNC_COLUMNS,
  LOAN_SYNC_COLUMNS,
  type LoanDirection,
  type LoanEntryKind,
  type LoanEntrySyncColumn,
  type LoanSyncColumn,
} from "@jars/db";
import { loanPersonSchema } from "../domain/schemas";
import type { Checkpoint, Loan, LoanEntry } from "../domain/types";
import { loanTotals } from "../loans/effect";
import {
  ASSET_PRICES_RANGE,
  ASSET_PRICES_TAB,
  CHECKPOINTS_RANGE,
  CHECKPOINTS_TAB,
  INCOME_RULES_RANGE,
  INCOME_RULES_TAB,
  INVESTMENT_ENTRIES_RANGE,
  INVESTMENT_ENTRIES_TAB,
  INVESTMENTS_RANGE,
  INVESTMENTS_TAB,
  JAR_CATEGORIES_RANGE,
  JAR_CATEGORIES_TAB,
  JAR_ENTRIES_RANGE,
  JAR_ENTRIES_TAB,
  JAR_OVERRIDES_RANGE,
  JAR_OVERRIDES_TAB,
  JARS_RANGE,
  JARS_TAB,
  LOAN_DISPLAY_COLUMNS,
  LOAN_ENTRIES_RANGE,
  LOAN_ENTRIES_TAB,
  LOAN_ENTRY_DISPLAY_COLUMNS,
  LOANS_RANGE,
  LOANS_TAB,
  type TabSpec,
} from "../sheets/specs";
import {
  cell,
  type DecodedTab,
  type DecodeResult,
  decodeTab,
  isBlank,
  Reader,
  type SheetCell,
} from "./codec-cells";
import { sameInstant } from "./instant";
import {
  type AssetPriceRecord,
  assetPriceContentEqual,
  decodeAssetPriceRow,
  decodeInvestmentEntryRow,
  decodeInvestmentRow,
  encodeAssetPriceRow,
  encodeInvestmentEntryRow,
  encodeInvestmentRow,
  type InvestmentDisplayLookup,
  type InvestmentEntryRecord,
  type InvestmentRecord,
  investmentContentEqual,
  investmentEntryContentEqual,
} from "./investment-codecs";
import {
  decodeIncomeRuleRow,
  decodeJarCategoryRow,
  decodeJarEntryRow,
  decodeJarOverrideRow,
  decodeJarRow,
  encodeIncomeRuleRow,
  encodeJarCategoryRow,
  encodeJarEntryRow,
  encodeJarOverrideRow,
  encodeJarRow,
  type IncomeRuleRecord,
  incomeRuleContentEqual,
  type JarCategoryRecord,
  type JarDisplayLookup,
  type JarEntryRecord,
  type JarOverrideRecord,
  type JarRecord,
  jarCategoryContentEqual,
  jarContentEqual,
  jarEntryContentEqual,
  jarOverrideContentEqual,
} from "./jar-codecs";
import type { JarPlanDisplayLookup, JarPlanRecords } from "./jar-plan-codecs";
import { JAR_PLAN_TABLES } from "./jar-plan-tables";
import {
  decodeCheckpointRow,
  encodeCheckpointRow,
  FIRST_DATA_ROW_INDEX,
} from "./row-codec";
import type {
  LwwSyncTable,
  LwwTableNames,
  ReconcileEntry,
  RemoteRow,
  TablePlan,
} from "./sync-types";

// ---------------------------------------------------------------------------
// records

export type LoanRecord = Loan;
export type LoanEntryRecord = LoanEntry;
export type {
  AssetPriceRecord,
  IncomeRuleRecord,
  InvestmentEntryRecord,
  InvestmentRecord,
  JarCategoryRecord,
  JarEntryRecord,
  JarOverrideRecord,
  JarRecord,
};

/** Record type of each plain LWW table, by plan / snapshot key. */
export interface LwwRecords extends JarPlanRecords {
  checkpoints: Checkpoint;
  loans: LoanRecord;
  loanEntries: LoanEntryRecord;
  jars: JarRecord;
  jarCategories: JarCategoryRecord;
  jarEntries: JarEntryRecord;
  incomeRules: IncomeRuleRecord;
  jarOverrides: JarOverrideRecord;
  investments: InvestmentRecord;
  investmentEntries: InvestmentEntryRecord;
  assetPrices: AssetPriceRecord;
}
export type LwwTableKey = keyof LwwRecords;

export type { LwwSyncTable, LwwTableNames };

/** Keys in processing / sheet order (after categories and transactions). */
export const LWW_TABLE_KEYS = [
  "checkpoints",
  "loans",
  "loanEntries",
  "jars",
  "jarCategories",
  "jarEntries",
  "incomeRules",
  "jarOverrides",
  "investments",
  "investmentEntries",
  "assetPrices",
  "jarBills",
  "jarBillMarks",
  "goalCycleMarks",
] as const satisfies readonly LwwTableKey[];

/**
 * Per-key value shapes used across the sync module. `mapLwwKeys(shape, fn)`
 * builds `{ [K in LwwTableKey]: LwwShapes<K>[shape] }` from a generic `fn`,
 * type-checked per key (TS cannot take a type constructor as a parameter,
 * so the shapes are named here).
 */
export interface LwwShapes<K extends LwwTableKey> {
  records: LwwRecords[K][];
  remoteRows: RemoteRow<LwwRecords[K]>[];
  plan: TablePlan<LwwRecords[K]>;
  entries: Map<string, ReconcileEntry<LwwRecords[K], never>>;
  sheetRows: SheetCell[][];
  decoded: DecodedTab<LwwRecords[K]>;
}
export type LwwShape = keyof LwwShapes<LwwTableKey>;
export type LwwPerKey<S extends LwwShape> = {
  [K in LwwTableKey]: LwwShapes<K>[S];
};

/** A local write of one plain LWW table (see `LocalWrite`). */
export type LwwLocalWrite<K extends LwwTableKey = LwwTableKey> = {
  [P in K]: {
    table: LwwTableNames[P];
    op: "insert" | "update";
    record: LwwRecords[P];
  };
}[K];

// ---------------------------------------------------------------------------
// display lookups (final state of the cycle)

export interface DisplayLookup
  extends JarDisplayLookup,
    InvestmentDisplayLookup,
    JarPlanDisplayLookup {
  categoryName(id: string): string | undefined;
  loan(id: string): { person: string; direction: LoanDirection } | undefined;
  /** principal − repaid − forgiven over live entries, clamped to ≥ 0. */
  loanOutstanding(id: string): number;
  /** Name of a jar (soft-deleted ones included), undefined when unknown. */
  jarName(id: string): string | undefined;
}

export interface DisplayState {
  categories?: Iterable<{ id: string; name: string }>;
  loans?: Iterable<LoanRecord>;
  loanEntries?: Iterable<LoanEntryRecord>;
  jars?: Iterable<{ id: string; name: string }>;
  investments?: Iterable<{ id: string; name: string }>;
  jarBills?: Iterable<{ id: string; name: string }>;
}

export function buildDisplayLookup(state: DisplayState): DisplayLookup {
  const cats = new Map<string, string>();
  for (const c of state.categories ?? []) cats.set(c.id, c.name);
  const jarNames = new Map<string, string>();
  for (const j of state.jars ?? []) jarNames.set(j.id, j.name);
  const investmentNames = new Map<string, string>();
  for (const i of state.investments ?? []) investmentNames.set(i.id, i.name);
  const billNames = new Map<string, string>();
  for (const b of state.jarBills ?? []) billNames.set(b.id, b.name);
  const loans = new Map<string, LoanRecord>();
  for (const l of state.loans ?? []) loans.set(l.id, l);
  const live = new Map<string, LoanEntryRecord[]>();
  for (const e of state.loanEntries ?? []) {
    if (e.deletedAt !== null) continue;
    const list = live.get(e.loanId);
    if (list === undefined) live.set(e.loanId, [e]);
    else list.push(e);
  }
  return {
    categoryName: (id) => cats.get(id),
    jarName: (id) => jarNames.get(id),
    investmentName: (id) => investmentNames.get(id),
    billName: (id) => billNames.get(id),
    loan: (id) => {
      const l = loans.get(id);
      return l === undefined
        ? undefined
        : { person: l.person, direction: l.direction };
    },
    loanOutstanding: (id) => loanTotals(live.get(id) ?? []).outstanding,
  };
}

export const EMPTY_DISPLAY_LOOKUP: DisplayLookup = buildDisplayLookup({});

const DIRECTION_LABEL: Record<LoanDirection, string> = {
  lend: "Cho mượn",
  borrow: "Đi mượn",
};
const KIND_LABEL: Record<
  LoanEntryKind,
  Record<LoanDirection | "unknown", string>
> = {
  principal: { lend: "Cho mượn", borrow: "Đi mượn", unknown: "Gốc" },
  repayment: { lend: "Nhận trả", borrow: "Trả nợ", unknown: "Trả" },
  forgive: { lend: "Xoá nợ", borrow: "Xoá nợ", unknown: "Xoá nợ" },
};

// ---------------------------------------------------------------------------
// content equality (timestamps compared as instants)

export function checkpointContentEqual(a: Checkpoint, b: Checkpoint): boolean {
  return (
    a.id === b.id &&
    a.amount === b.amount &&
    a.note === b.note &&
    a.origin === b.origin &&
    sameInstant(a.at, b.at) &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function loanContentEqual(a: LoanRecord, b: LoanRecord): boolean {
  return (
    a.id === b.id &&
    a.direction === b.direction &&
    a.person === b.person &&
    a.note === b.note &&
    a.dueDate === b.dueDate &&
    a.origin === b.origin &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function loanEntryContentEqual(
  a: LoanEntryRecord,
  b: LoanEntryRecord,
): boolean {
  return (
    a.id === b.id &&
    a.loanId === b.loanId &&
    a.kind === b.kind &&
    a.amount === b.amount &&
    a.note === b.note &&
    a.origin === b.origin &&
    sameInstant(a.occurredAt, b.occurredAt) &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

// ---------------------------------------------------------------------------
// encode

export function encodeLoanRow(
  l: LoanRecord,
  lookup: DisplayLookup = EMPTY_DISPLAY_LOOKUP,
): SheetCell[] {
  const values: Record<LoanSyncColumn, string | number | null> = {
    id: l.id,
    direction: l.direction,
    person: l.person,
    note: l.note,
    due_date: l.dueDate,
    updated_at: l.updatedAt,
    deleted_at: l.deletedAt,
    origin: l.origin,
  };
  return [
    l.person,
    DIRECTION_LABEL[l.direction],
    lookup.loanOutstanding(l.id),
    ...LOAN_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeLoanEntryRow(
  e: LoanEntryRecord,
  lookup: DisplayLookup = EMPTY_DISPLAY_LOOKUP,
): SheetCell[] {
  const values: Record<LoanEntrySyncColumn, string | number | null> = {
    id: e.id,
    loan_id: e.loanId,
    kind: e.kind,
    amount: e.amount,
    occurred_at: e.occurredAt,
    note: e.note,
    updated_at: e.updatedAt,
    deleted_at: e.deletedAt,
    origin: e.origin,
  };
  const loan = lookup.loan(e.loanId);
  return [
    loan?.person ?? "",
    KIND_LABEL[e.kind][loan?.direction ?? "unknown"],
    e.amount,
    ...LOAN_ENTRY_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

// ---------------------------------------------------------------------------
// decode

/** Blank row, or a row with only display cells (hand-typed) → malformed. */
function preCheck(
  cells: readonly unknown[],
  offset: number,
  span: string,
): DecodeResult<never> | null {
  if (isBlank(cells)) return { kind: "blank" };
  if (isBlank(cells.slice(offset))) {
    return {
      kind: "malformed",
      id: null,
      error: `machine columns ${span} empty (hand-entered row is not synced)`,
    };
  }
  return null;
}

const LOAN_OFFSET = LOAN_DISPLAY_COLUMNS.length;
const LOAN_ENTRY_OFFSET = LOAN_ENTRY_DISPLAY_COLUMNS.length;

export function decodeLoanRow(
  cells: readonly unknown[],
): DecodeResult<LoanRecord> {
  const pre = preCheck(cells, LOAN_OFFSET, "D–K");
  if (pre !== null) return pre;
  const r = new Reader(cells, LOAN_SYNC_COLUMNS, LOAN_OFFSET);
  const id = r.uuid("id");
  const direction = r.oneOf("direction", LOAN_DIRECTIONS);
  const personRaw = r.required("person");
  const person = loanPersonSchema.safeParse(personRaw);
  if (personRaw !== "" && !person.success) {
    r.errors.push(`person: invalid "${personRaw}"`);
  }
  const note = r.note("note");
  const dueDate = r.optionalDate("due_date");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  const bad = r.malformed("id");
  if (bad !== null || !person.success) {
    return bad ?? { kind: "malformed", id, error: "invalid row" };
  }
  return {
    kind: "ok",
    record: {
      id,
      direction,
      person: person.data,
      note,
      dueDate,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeLoanEntryRow(
  cells: readonly unknown[],
): DecodeResult<LoanEntryRecord> {
  const pre = preCheck(cells, LOAN_ENTRY_OFFSET, "D–L");
  if (pre !== null) return pre;
  const r = new Reader(cells, LOAN_ENTRY_SYNC_COLUMNS, LOAN_ENTRY_OFFSET);
  const id = r.uuid("id");
  const loanId = r.uuid("loan_id");
  const kind = r.oneOf("kind", LOAN_ENTRY_KINDS);
  const amount = r.positiveAmount("amount");
  // Local queries compare occurred_at as +07:00 strings (like transactions).
  const occurredAt = r.vnInstant("occurred_at");
  const note = r.note("note");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: {
      id,
      loanId,
      kind,
      amount,
      occurredAt,
      note,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

// ---------------------------------------------------------------------------
// the shared description

export interface LwwTableDef<K extends LwwTableKey> {
  key: K;
  /** SQL table = sheet tab title = `SyncConflict.table`. */
  table: LwwTableNames[K];
  tab: TabSpec;
  /** Full-column read range (`<tab>!A:<last>`). */
  range: string;
  contentEqual(a: LwwRecords[K], b: LwwRecords[K]): boolean;
  /** Display columns (never read back) + machine columns. */
  encode(record: LwwRecords[K], lookup: DisplayLookup): SheetCell[];
  decode(cells: readonly unknown[]): DecodeResult<LwwRecords[K]>;
}

export const LWW_TABLES: { readonly [K in LwwTableKey]: LwwTableDef<K> } = {
  checkpoints: {
    key: "checkpoints",
    table: "balance_checkpoints",
    tab: CHECKPOINTS_TAB,
    range: CHECKPOINTS_RANGE,
    contentEqual: checkpointContentEqual,
    encode: (r) => encodeCheckpointRow(r),
    decode: decodeCheckpointRow,
  },
  loans: {
    key: "loans",
    table: "loans",
    tab: LOANS_TAB,
    range: LOANS_RANGE,
    contentEqual: loanContentEqual,
    encode: encodeLoanRow,
    decode: decodeLoanRow,
  },
  loanEntries: {
    key: "loanEntries",
    table: "loan_entries",
    tab: LOAN_ENTRIES_TAB,
    range: LOAN_ENTRIES_RANGE,
    contentEqual: loanEntryContentEqual,
    encode: encodeLoanEntryRow,
    decode: decodeLoanEntryRow,
  },
  jars: {
    key: "jars",
    table: "jars",
    tab: JARS_TAB,
    range: JARS_RANGE,
    contentEqual: jarContentEqual,
    encode: encodeJarRow,
    decode: decodeJarRow,
  },
  jarCategories: {
    key: "jarCategories",
    table: "jar_categories",
    tab: JAR_CATEGORIES_TAB,
    range: JAR_CATEGORIES_RANGE,
    contentEqual: jarCategoryContentEqual,
    encode: encodeJarCategoryRow,
    decode: decodeJarCategoryRow,
  },
  jarEntries: {
    key: "jarEntries",
    table: "jar_entries",
    tab: JAR_ENTRIES_TAB,
    range: JAR_ENTRIES_RANGE,
    contentEqual: jarEntryContentEqual,
    encode: encodeJarEntryRow,
    decode: decodeJarEntryRow,
  },
  incomeRules: {
    key: "incomeRules",
    table: "income_rules",
    tab: INCOME_RULES_TAB,
    range: INCOME_RULES_RANGE,
    contentEqual: incomeRuleContentEqual,
    encode: encodeIncomeRuleRow,
    decode: decodeIncomeRuleRow,
  },
  jarOverrides: {
    key: "jarOverrides",
    table: "jar_overrides",
    tab: JAR_OVERRIDES_TAB,
    range: JAR_OVERRIDES_RANGE,
    contentEqual: jarOverrideContentEqual,
    encode: encodeJarOverrideRow,
    decode: decodeJarOverrideRow,
  },
  investments: {
    key: "investments",
    table: "investments",
    tab: INVESTMENTS_TAB,
    range: INVESTMENTS_RANGE,
    contentEqual: investmentContentEqual,
    encode: (r) => encodeInvestmentRow(r),
    decode: decodeInvestmentRow,
  },
  investmentEntries: {
    key: "investmentEntries",
    table: "investment_entries",
    tab: INVESTMENT_ENTRIES_TAB,
    range: INVESTMENT_ENTRIES_RANGE,
    contentEqual: investmentEntryContentEqual,
    encode: encodeInvestmentEntryRow,
    decode: decodeInvestmentEntryRow,
  },
  assetPrices: {
    key: "assetPrices",
    table: "asset_prices",
    tab: ASSET_PRICES_TAB,
    range: ASSET_PRICES_RANGE,
    contentEqual: assetPriceContentEqual,
    encode: (r) => encodeAssetPriceRow(r),
    decode: decodeAssetPriceRow,
  },
  ...JAR_PLAN_TABLES,
};

/**
 * `{ [K in LwwTableKey]: LwwShapes<K>[shape] }`, one `fn(key)` per key in
 * `LWW_TABLE_KEYS` order; `fn`'s result is checked per key against the
 * shape. `shape` only selects the type.
 * e.g. `mapLwwKeys("records", (k) => LWW_STORES[k].readAll(db))`.
 */
export function mapLwwKeys<S extends LwwShape>(
  _shape: S,
  fn: <K extends LwwTableKey>(key: K) => LwwShapes<K>[S],
): LwwPerKey<S> {
  const out: Partial<Record<LwwTableKey, unknown>> = {};
  for (const k of LWW_TABLE_KEYS) out[k] = fn(k);
  // every key was just set to fn(k): LwwShapes<k>[S]
  return out as LwwPerKey<S>;
}

/** The key of a plain LWW table name, or undefined (categories / transactions). */
export function lwwKeyOf(table: string): LwwTableKey | undefined {
  return LWW_TABLE_KEYS.find((k) => LWW_TABLES[k].table === table);
}

export function isLwwWriteOf<K extends LwwTableKey>(
  w: { table: string },
  key: K,
): w is LwwLocalWrite<K> {
  return w.table === LWW_TABLES[key].table;
}

/** Decode the data rows (header excluded) of a plain LWW tab. */
export function decodeLwwTab<K extends LwwTableKey>(
  key: K,
  dataRows: readonly (readonly unknown[])[],
  firstRowIndex: number = FIRST_DATA_ROW_INDEX,
): DecodedTab<LwwRecords[K]> {
  const def: LwwTableDef<K> = LWW_TABLES[key];
  return decodeTab(def.table, dataRows, firstRowIndex, (c) => def.decode(c));
}
