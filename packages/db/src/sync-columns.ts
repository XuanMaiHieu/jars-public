import type { Table } from "drizzle-orm";
import type {
  assetPrices,
  balanceCheckpoints,
  budgetAmounts,
  budgets,
  categories,
  goalCycleMarks,
  incomeRules,
  investmentEntries,
  investments,
  jarBillMarks,
  jarBills,
  jarCategories,
  jarEntries,
  jarOverrides,
  jars,
  loanEntries,
  loans,
  transactions,
} from "./schema";

/** Union of the SQL column names of a Drizzle table (compile-time drift guard). */
type SqlColumnName<T extends Table> =
  T["_"]["columns"][keyof T["_"]["columns"]]["_"]["name"];

/**
 * Machine-read columns of the Sheet `transactions` tab, in sheet order
 * (sync-protocol §2, columns E–L). Columns A–D are display-only.
 */
export const TRANSACTION_SYNC_COLUMNS = [
  "id",
  "category_id",
  "occurred_at",
  "amount",
  "updated_at",
  "deleted_at",
  "origin",
  "note",
] as const satisfies readonly SqlColumnName<typeof transactions>[];

/** Columns of the Sheet `categories` tab, in sheet order (sync-protocol §2). */
export const CATEGORY_SYNC_COLUMNS = [
  "id",
  "name",
  "type",
  "icon",
  "color",
  "sort_order",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof categories>[];

/**
 * Machine-read columns of the Sheet `balance_checkpoints` tab, in sheet order
 * (sync-protocol §2, columns D–J). Columns A–C are display-only.
 */
export const CHECKPOINT_SYNC_COLUMNS = [
  "id",
  "at",
  "amount",
  "updated_at",
  "deleted_at",
  "origin",
  "note",
] as const satisfies readonly SqlColumnName<typeof balanceCheckpoints>[];

/** Machine-read columns of the Sheet `budgets` tab, in sheet order (ADR 18). */
export const BUDGET_SYNC_COLUMNS = [
  "id",
  "name",
  "icon",
  "color",
  "period",
  "scope",
  "category_ids",
  "start_date",
  "end_date",
  "rollover",
  "alert_pct",
  "sort_order",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof budgets>[];

/** Machine-read columns of the Sheet `budget_amounts` tab (ADR 18). */
export const BUDGET_AMOUNT_SYNC_COLUMNS = [
  "id",
  "budget_id",
  "effective_from",
  "amount",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof budgetAmounts>[];

/** Machine-read columns of the Sheet `loans` tab (ADR 19). */
export const LOAN_SYNC_COLUMNS = [
  "id",
  "direction",
  "person",
  "note",
  "due_date",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof loans>[];

/** Machine-read columns of the Sheet `loan_entries` tab (ADR 19). */
export const LOAN_ENTRY_SYNC_COLUMNS = [
  "id",
  "loan_id",
  "kind",
  "amount",
  "occurred_at",
  "note",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof loanEntries>[];

/** Machine-read columns of the Sheet `jars` tab (ADR 20). */
export const JAR_SYNC_COLUMNS = [
  "id",
  "name",
  "icon",
  "color",
  "kind",
  "parent_id",
  "start_date",
  "target",
  "deadline",
  "feed_bps",
  "status",
  "sort_order",
  "updated_at",
  "deleted_at",
  "origin",
  "feed_monthly",
  "renew_months",
  "cycle_start",
  "monthly_limit",
] as const satisfies readonly SqlColumnName<typeof jars>[];

/** Machine-read columns of the Sheet `jar_categories` tab (ADR 20). */
export const JAR_CATEGORY_SYNC_COLUMNS = [
  "id",
  "category_id",
  "jar_id",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof jarCategories>[];

/** Machine-read columns of the Sheet `jar_entries` tab (ADR 20). */
export const JAR_ENTRY_SYNC_COLUMNS = [
  "id",
  "jar_id",
  "kind",
  "amount",
  "occurred_at",
  "source_tx_id",
  "transfer_group",
  "note",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof jarEntries>[];

/** Machine-read columns of the Sheet `income_rules` tab (ADR 20). */
export const INCOME_RULE_SYNC_COLUMNS = [
  "id",
  "name",
  "category_ids",
  "lines",
  "auto_apply",
  "sort_order",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof incomeRules>[];

/** Machine-read columns of the Sheet `jar_overrides` tab (ADR 20). */
export const JAR_OVERRIDE_SYNC_COLUMNS = [
  "id",
  "transaction_id",
  "jar_id",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof jarOverrides>[];

/** Machine-read columns of the Sheet `investments` tab (ADR 21). */
export const INVESTMENT_SYNC_COLUMNS = [
  "id",
  "asset",
  "product",
  "provider",
  "name",
  "note",
  "sort_order",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof investments>[];

/** Machine-read columns of the Sheet `investment_entries` tab (ADR 21). */
export const INVESTMENT_ENTRY_SYNC_COLUMNS = [
  "id",
  "investment_id",
  "kind",
  "qty_milli",
  "amount",
  "occurred_at",
  "note",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof investmentEntries>[];

/** Machine-read columns of the Sheet `asset_prices` tab (ADR 21). */
export const ASSET_PRICE_SYNC_COLUMNS = [
  "id",
  "provider",
  "product",
  "date",
  "buy",
  "sell",
  "fetched_at",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof assetPrices>[];

/** Machine-read columns of the Sheet `jar_bills` tab (ADR 24). */
export const JAR_BILL_SYNC_COLUMNS = [
  "id",
  "jar_id",
  "name",
  "amount",
  "due_day",
  "category_id",
  "start_month",
  "end_month",
  "sort_order",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof jarBills>[];

/** Machine-read columns of the Sheet `jar_bill_marks` tab (ADR 24). */
export const JAR_BILL_MARK_SYNC_COLUMNS = [
  "id",
  "bill_id",
  "month",
  "kind",
  "transaction_id",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof jarBillMarks>[];

/** Machine-read columns of the Sheet `goal_cycle_marks` tab (ADR 25). */
export const GOAL_CYCLE_MARK_SYNC_COLUMNS = [
  "id",
  "jar_id",
  "cycle_start",
  "cycle_deadline",
  "kind",
  "updated_at",
  "deleted_at",
  "origin",
] as const satisfies readonly SqlColumnName<typeof goalCycleMarks>[];

export type TransactionSyncColumn = (typeof TRANSACTION_SYNC_COLUMNS)[number];
export type CategorySyncColumn = (typeof CATEGORY_SYNC_COLUMNS)[number];
export type CheckpointSyncColumn = (typeof CHECKPOINT_SYNC_COLUMNS)[number];
export type BudgetSyncColumn = (typeof BUDGET_SYNC_COLUMNS)[number];
export type BudgetAmountSyncColumn =
  (typeof BUDGET_AMOUNT_SYNC_COLUMNS)[number];
export type LoanSyncColumn = (typeof LOAN_SYNC_COLUMNS)[number];
export type LoanEntrySyncColumn = (typeof LOAN_ENTRY_SYNC_COLUMNS)[number];
export type JarSyncColumn = (typeof JAR_SYNC_COLUMNS)[number];
export type JarCategorySyncColumn = (typeof JAR_CATEGORY_SYNC_COLUMNS)[number];
export type JarEntrySyncColumn = (typeof JAR_ENTRY_SYNC_COLUMNS)[number];
export type IncomeRuleSyncColumn = (typeof INCOME_RULE_SYNC_COLUMNS)[number];
export type JarOverrideSyncColumn = (typeof JAR_OVERRIDE_SYNC_COLUMNS)[number];
export type InvestmentSyncColumn = (typeof INVESTMENT_SYNC_COLUMNS)[number];
export type InvestmentEntrySyncColumn =
  (typeof INVESTMENT_ENTRY_SYNC_COLUMNS)[number];
export type AssetPriceSyncColumn = (typeof ASSET_PRICE_SYNC_COLUMNS)[number];
export type JarBillSyncColumn = (typeof JAR_BILL_SYNC_COLUMNS)[number];
export type JarBillMarkSyncColumn = (typeof JAR_BILL_MARK_SYNC_COLUMNS)[number];
export type GoalCycleMarkSyncColumn =
  (typeof GOAL_CYCLE_MARK_SYNC_COLUMNS)[number];
