// Platform-neutral entry: no Node / RN APIs here (core and Expo import it).
// Node-only helpers (migrations folder path) live in `@jars/db/node`.
export * from "./schema";
export * from "./sync-columns";

export const TABLES = {
  CATEGORIES: "categories",
  TRANSACTIONS: "transactions",
  META: "meta",
  BALANCE_CHECKPOINTS: "balance_checkpoints",
  BUDGETS: "budgets",
  BUDGET_AMOUNTS: "budget_amounts",
  LOANS: "loans",
  LOAN_ENTRIES: "loan_entries",
  JARS: "jars",
  JAR_CATEGORIES: "jar_categories",
  JAR_ENTRIES: "jar_entries",
  INCOME_RULES: "income_rules",
  JAR_OVERRIDES: "jar_overrides",
  INVESTMENTS: "investments",
  INVESTMENT_ENTRIES: "investment_entries",
  ASSET_PRICES: "asset_prices",
  JAR_BILLS: "jar_bills",
  JAR_BILL_MARKS: "jar_bill_marks",
  GOAL_CYCLE_MARKS: "goal_cycle_marks",
} as const;

export type TableName = (typeof TABLES)[keyof typeof TABLES];

/**
 * Tables mirrored to the Google Sheet (one tab each). `meta` is local-only.
 * `budgets` / `budget_amounts` are no longer synced (PRD-04 v2 §11 Q1,
 * J-02): the tables stay, their Sheet tabs are left untouched.
 */
export const SYNCED_TABLES = [
  TABLES.CATEGORIES,
  TABLES.TRANSACTIONS,
  TABLES.BALANCE_CHECKPOINTS,
  TABLES.LOANS,
  TABLES.LOAN_ENTRIES,
  TABLES.JARS,
  TABLES.JAR_CATEGORIES,
  TABLES.JAR_ENTRIES,
  TABLES.INCOME_RULES,
  TABLES.JAR_OVERRIDES,
  TABLES.INVESTMENTS,
  TABLES.INVESTMENT_ENTRIES,
  TABLES.ASSET_PRICES,
  TABLES.JAR_BILLS,
  TABLES.JAR_BILL_MARKS,
  TABLES.GOAL_CYCLE_MARKS,
] as const;
export type SyncedTableName = (typeof SYNCED_TABLES)[number];
