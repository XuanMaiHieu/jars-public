import {
  ASSET_PRICE_SYNC_COLUMNS,
  CATEGORY_SYNC_COLUMNS,
  CHECKPOINT_SYNC_COLUMNS,
  GOAL_CYCLE_MARK_SYNC_COLUMNS,
  INCOME_RULE_SYNC_COLUMNS,
  INVESTMENT_ENTRY_SYNC_COLUMNS,
  INVESTMENT_SYNC_COLUMNS,
  JAR_BILL_MARK_SYNC_COLUMNS,
  JAR_BILL_SYNC_COLUMNS,
  JAR_CATEGORY_SYNC_COLUMNS,
  JAR_ENTRY_SYNC_COLUMNS,
  JAR_OVERRIDE_SYNC_COLUMNS,
  JAR_SYNC_COLUMNS,
  LOAN_ENTRY_SYNC_COLUMNS,
  LOAN_SYNC_COLUMNS,
  TRANSACTION_SYNC_COLUMNS,
} from "@jars/db";

export interface TabSpec {
  title: string;
  /** Row 1, exact column order. */
  header: readonly string[];
}

export const TAB_TRANSACTIONS = "transactions";
export const TAB_CATEGORIES = "categories";
export const TAB_SYNC_LOG = "sync_log";
export const TAB_CHECKPOINTS = "balance_checkpoints";
export const TAB_LOANS = "loans";
export const TAB_LOAN_ENTRIES = "loan_entries";
export const TAB_JARS = "jars";
export const TAB_JAR_CATEGORIES = "jar_categories";
export const TAB_JAR_ENTRIES = "jar_entries";
export const TAB_INCOME_RULES = "income_rules";
export const TAB_JAR_OVERRIDES = "jar_overrides";
export const TAB_INVESTMENTS = "investments";
export const TAB_INVESTMENT_ENTRIES = "investment_entries";
export const TAB_ASSET_PRICES = "asset_prices";
export const TAB_JAR_BILLS = "jar_bills";
export const TAB_JAR_BILL_MARKS = "jar_bill_marks";
export const TAB_GOAL_CYCLE_MARKS = "goal_cycle_marks";

/** Columns A–D of `transactions`: human display only, never read back (sync-protocol §2). */
export const TRANSACTION_DISPLAY_COLUMNS = [
  "Ngày",
  "Phân loại",
  "Ghi chú",
  "Số tiền",
] as const;

/** Columns A–C of `balance_checkpoints`: human display only, never read back (ADR 17). */
export const CHECKPOINT_DISPLAY_COLUMNS = ["Ngày", "Số dư", "Ghi chú"] as const;

/**
 * Display columns (left of the machine columns) of the ADR 19 / 20 tabs:
 * human display only, never read back; looked up from the cycle's final
 * state (sync-protocol §2).
 */
export const LOAN_DISPLAY_COLUMNS = ["Người", "Chiều", "Còn nợ"] as const;
export const LOAN_ENTRY_DISPLAY_COLUMNS = ["Người", "Loại", "Số tiền"] as const;
export const JAR_DISPLAY_COLUMNS = ["Tên", "Loại", "Hũ mẹ"] as const;
export const JAR_CATEGORY_DISPLAY_COLUMNS = ["Danh mục", "Hũ"] as const;
export const JAR_ENTRY_DISPLAY_COLUMNS = ["Hũ", "Loại", "Số tiền"] as const;
export const INCOME_RULE_DISPLAY_COLUMNS = ["Tên", "Danh mục thu"] as const;
export const JAR_OVERRIDE_DISPLAY_COLUMNS = ["Hũ"] as const;
/** Display columns A–C of the ADR 21 tabs (never read back). */
export const INVESTMENT_DISPLAY_COLUMNS = ["Tên", "Sản phẩm", "Tiệm"] as const;
export const INVESTMENT_ENTRY_DISPLAY_COLUMNS = [
  "Vị thế",
  "Loại",
  "Số tiền",
] as const;
export const ASSET_PRICE_DISPLAY_COLUMNS = [
  "Ngày",
  "Tiệm · sản phẩm",
  "Giá mua vào",
] as const;
/** Display column A of the ADR 24 / 25 tabs (never read back). */
export const JAR_BILL_DISPLAY_COLUMNS = ["Hũ"] as const;
export const JAR_BILL_MARK_DISPLAY_COLUMNS = ["Khoản"] as const;
export const GOAL_CYCLE_MARK_DISPLAY_COLUMNS = ["Mục tiêu"] as const;

export const SYNC_LOG_COLUMNS = [
  "at",
  "origin",
  "device_id",
  "pulled",
  "pushed",
  "conflicts",
  "duration_ms",
  "status",
  "error",
] as const;

export const TRANSACTIONS_TAB: TabSpec = {
  title: TAB_TRANSACTIONS,
  header: [...TRANSACTION_DISPLAY_COLUMNS, ...TRANSACTION_SYNC_COLUMNS],
};
export const CATEGORIES_TAB: TabSpec = {
  title: TAB_CATEGORIES,
  header: [...CATEGORY_SYNC_COLUMNS],
};
export const SYNC_LOG_TAB: TabSpec = {
  title: TAB_SYNC_LOG,
  header: [...SYNC_LOG_COLUMNS],
};

export const CHECKPOINTS_TAB: TabSpec = {
  title: TAB_CHECKPOINTS,
  header: [...CHECKPOINT_DISPLAY_COLUMNS, ...CHECKPOINT_SYNC_COLUMNS],
};

export const LOANS_TAB: TabSpec = {
  title: TAB_LOANS,
  header: [...LOAN_DISPLAY_COLUMNS, ...LOAN_SYNC_COLUMNS],
};
export const LOAN_ENTRIES_TAB: TabSpec = {
  title: TAB_LOAN_ENTRIES,
  header: [...LOAN_ENTRY_DISPLAY_COLUMNS, ...LOAN_ENTRY_SYNC_COLUMNS],
};
export const JARS_TAB: TabSpec = {
  title: TAB_JARS,
  header: [...JAR_DISPLAY_COLUMNS, ...JAR_SYNC_COLUMNS],
};
export const JAR_CATEGORIES_TAB: TabSpec = {
  title: TAB_JAR_CATEGORIES,
  header: [...JAR_CATEGORY_DISPLAY_COLUMNS, ...JAR_CATEGORY_SYNC_COLUMNS],
};
export const JAR_ENTRIES_TAB: TabSpec = {
  title: TAB_JAR_ENTRIES,
  header: [...JAR_ENTRY_DISPLAY_COLUMNS, ...JAR_ENTRY_SYNC_COLUMNS],
};
export const INCOME_RULES_TAB: TabSpec = {
  title: TAB_INCOME_RULES,
  header: [...INCOME_RULE_DISPLAY_COLUMNS, ...INCOME_RULE_SYNC_COLUMNS],
};
export const JAR_OVERRIDES_TAB: TabSpec = {
  title: TAB_JAR_OVERRIDES,
  header: [...JAR_OVERRIDE_DISPLAY_COLUMNS, ...JAR_OVERRIDE_SYNC_COLUMNS],
};

export const INVESTMENTS_TAB: TabSpec = {
  title: TAB_INVESTMENTS,
  header: [...INVESTMENT_DISPLAY_COLUMNS, ...INVESTMENT_SYNC_COLUMNS],
};
export const INVESTMENT_ENTRIES_TAB: TabSpec = {
  title: TAB_INVESTMENT_ENTRIES,
  header: [
    ...INVESTMENT_ENTRY_DISPLAY_COLUMNS,
    ...INVESTMENT_ENTRY_SYNC_COLUMNS,
  ],
};
export const ASSET_PRICES_TAB: TabSpec = {
  title: TAB_ASSET_PRICES,
  header: [...ASSET_PRICE_DISPLAY_COLUMNS, ...ASSET_PRICE_SYNC_COLUMNS],
};

export const JAR_BILLS_TAB: TabSpec = {
  title: TAB_JAR_BILLS,
  header: [...JAR_BILL_DISPLAY_COLUMNS, ...JAR_BILL_SYNC_COLUMNS],
};
export const JAR_BILL_MARKS_TAB: TabSpec = {
  title: TAB_JAR_BILL_MARKS,
  header: [...JAR_BILL_MARK_DISPLAY_COLUMNS, ...JAR_BILL_MARK_SYNC_COLUMNS],
};
export const GOAL_CYCLE_MARKS_TAB: TabSpec = {
  title: TAB_GOAL_CYCLE_MARKS,
  header: [...GOAL_CYCLE_MARK_DISPLAY_COLUMNS, ...GOAL_CYCLE_MARK_SYNC_COLUMNS],
};

/**
 * The canonical tabs, in sheet order (`balance_checkpoints` = 4th, ADR 17;
 * loans / loan_entries, ADR 19; the five jar tabs, ADR 20; the three
 * investment tabs, ADR 21; bills, bill marks, goal cycle marks, ADR 24 /
 * 25). `ensureTabs`
 * creates any missing one (older sheets get them on the first cycle).
 * `budgets` / `budget_amounts` (ADR 18) are no longer synced (PRD-04 v2
 * §11 Q1): not created, not read, not written; an existing tab is left
 * as is.
 */
export const SHEET_TAB_SPECS: readonly TabSpec[] = [
  TRANSACTIONS_TAB,
  CATEGORIES_TAB,
  SYNC_LOG_TAB,
  CHECKPOINTS_TAB,
  LOANS_TAB,
  LOAN_ENTRIES_TAB,
  JARS_TAB,
  JAR_CATEGORIES_TAB,
  JAR_ENTRIES_TAB,
  INCOME_RULES_TAB,
  JAR_OVERRIDES_TAB,
  INVESTMENTS_TAB,
  INVESTMENT_ENTRIES_TAB,
  ASSET_PRICES_TAB,
  JAR_BILLS_TAB,
  JAR_BILL_MARKS_TAB,
  GOAL_CYCLE_MARKS_TAB,
];

/** Full-column read ranges used by the sync cycle (sync-protocol §3). */
export const TRANSACTIONS_RANGE = `${TAB_TRANSACTIONS}!A:L`;
export const CATEGORIES_RANGE = `${TAB_CATEGORIES}!A:I`;
export const CHECKPOINTS_RANGE = `${TAB_CHECKPOINTS}!A:J`;
export const LOANS_RANGE = `${TAB_LOANS}!A:K`;
export const LOAN_ENTRIES_RANGE = `${TAB_LOAN_ENTRIES}!A:L`;
export const JARS_RANGE = `${TAB_JARS}!A:U`;
export const JAR_CATEGORIES_RANGE = `${TAB_JAR_CATEGORIES}!A:H`;
export const JAR_ENTRIES_RANGE = `${TAB_JAR_ENTRIES}!A:N`;
export const INCOME_RULES_RANGE = `${TAB_INCOME_RULES}!A:K`;
export const JAR_OVERRIDES_RANGE = `${TAB_JAR_OVERRIDES}!A:G`;
export const INVESTMENTS_RANGE = `${TAB_INVESTMENTS}!A:M`;
export const INVESTMENT_ENTRIES_RANGE = `${TAB_INVESTMENT_ENTRIES}!A:M`;
export const ASSET_PRICES_RANGE = `${TAB_ASSET_PRICES}!A:M`;
export const JAR_BILLS_RANGE = `${TAB_JAR_BILLS}!A:M`;
export const JAR_BILL_MARKS_RANGE = `${TAB_JAR_BILL_MARKS}!A:I`;
export const GOAL_CYCLE_MARKS_RANGE = `${TAB_GOAL_CYCLE_MARKS}!A:I`;
