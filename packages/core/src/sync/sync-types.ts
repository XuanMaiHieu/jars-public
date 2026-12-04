/**
 * Leaf types shared by reconcile, the codecs and `lww-tables.ts` (kept here
 * so those modules never import each other in a cycle). Re-exported by
 * `reconcile.ts`.
 */
import type { Category, Checkpoint, Transaction } from "../domain/types";

export type CategoryRecord = Category;
export type TransactionRecord = Transaction;
export type CheckpointRecord = Checkpoint;

/** SQL table / sheet tab name of each plain LWW table key (`lww-tables.ts`). */
export interface LwwTableNames {
  checkpoints: "balance_checkpoints";
  loans: "loans";
  loanEntries: "loan_entries";
  jars: "jars";
  jarCategories: "jar_categories";
  jarEntries: "jar_entries";
  incomeRules: "income_rules";
  jarOverrides: "jar_overrides";
  investments: "investments";
  investmentEntries: "investment_entries";
  assetPrices: "asset_prices";
  jarBills: "jar_bills";
  jarBillMarks: "jar_bill_marks";
  goalCycleMarks: "goal_cycle_marks";
}
export type LwwSyncTable = LwwTableNames[keyof LwwTableNames];

export type SyncTable = "categories" | "transactions" | LwwSyncTable;

/** A parsed remote row. `rowIndex` is the 1-based sheet row (header = 1). */
export interface RemoteRow<T> {
  rowIndex: number;
  record: T;
}

export interface TablePlan<T> {
  /** Not on the sheet: append (one request per tab). */
  pushAppend: T[];
  /** On the sheet at `rowIndex`: overwrite the row. */
  pushUpdate: { rowIndex: number; record: T }[];
  /** Not local: insert the remote record verbatim. */
  pullInsert: T[];
  /** Local exists: replace with the remote record verbatim. */
  pullUpdate: T[];
}

/** Reconcile's per-id working state (internal to `reconcile.ts`). */
export interface ReconcileEntry<T, R extends string> {
  id: string;
  local: T | undefined;
  remote: RemoteRow<T> | undefined;
  /** Malformed sheet row carrying this id (repair target when no remote). */
  malformedRowIndex: number | undefined;
  /** undefined = skipped (no write on either side). */
  final: T | undefined;
  fixup: R | undefined;
  /** Tie with different content (remote won); reported unless skipped. */
  tie: boolean;
}

/** A remote row the codec could not parse (sheet edited by hand, …). */
export interface MalformedRemoteRow {
  table: SyncTable;
  rowIndex: number;
  /** The raw id cell when it was readable, else null. */
  id: string | null;
  error: string;
}
