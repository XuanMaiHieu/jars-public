import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/** Allowed values of `categories.type` (architecture §5). */
export const CATEGORY_TYPES = ["income", "expense"] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

/** Allowed values of the `origin` sync column (architecture §5). */
export const RECORD_ORIGINS = ["web", "android", "import"] as const;
export type RecordOrigin = (typeof RECORD_ORIGINS)[number];

const inList = (values: readonly string[]) =>
  sql.raw(values.map((v) => `'${v}'`).join(", "));

/**
 * Synced. `id` is a UUID (v4; v5 for imported rows). Timestamps are ISO 8601
 * text. Soft delete only: `deleted_at` set, never a hard DELETE.
 */
export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    type: text("type", { enum: CATEGORY_TYPES }).notNull(),
    icon: text("icon"),
    color: text("color"),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    uniqueIndex("categories_name_live_unique")
      .on(t.name)
      .where(sql`${t.deletedAt} IS NULL`),
    index("categories_updated_at_idx").on(t.updatedAt),
    check(
      "categories_type_check",
      sql`${t.type} IN (${inList(CATEGORY_TYPES)})`,
    ),
    check(
      "categories_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/** Synced. `amount` is integer VND, always > 0; sign comes from category type. */
export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    occurredAt: text("occurred_at").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
    amount: integer("amount").notNull(),
    note: text("note"),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("transactions_occurred_at_idx").on(t.occurredAt),
    index("transactions_category_id_idx").on(t.categoryId),
    index("transactions_updated_at_idx").on(t.updatedAt),
    // SQLite column types are advisory: also reject REAL/TEXT amounts (VND is integer).
    check(
      "transactions_amount_check",
      sql`typeof(${t.amount}) = 'integer' AND ${t.amount} > 0`,
    ),
    check(
      "transactions_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 17). A "Chốt số dư": the owner counted the real money at `at`.
 * `at` is ISO 8601 `+07:00` (normalised by core, like `occurred_at`).
 * `amount` is integer VND and MAY be negative (overdrawn).
 */
export const balanceCheckpoints = sqliteTable(
  "balance_checkpoints",
  {
    id: text("id").primaryKey(),
    at: text("at").notNull(),
    amount: integer("amount").notNull(),
    note: text("note"),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("balance_checkpoints_at_idx").on(t.at),
    index("balance_checkpoints_updated_at_idx").on(t.updatedAt),
    check(
      "balance_checkpoints_amount_check",
      sql`typeof(${t.amount}) = 'integer'`,
    ),
    check(
      "balance_checkpoints_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/** Allowed values of `budgets.period` (PRD-04 §2). */
export const BUDGET_PERIODS = ["week", "month", "year", "custom"] as const;
export type BudgetPeriod = (typeof BUDGET_PERIODS)[number];
/** Allowed values of `budgets.scope` (PRD-04 §2). */
export const BUDGET_SCOPES = ["all", "include", "exclude"] as const;
export type BudgetScope = (typeof BUDGET_SCOPES)[number];
/** Allowed values of `budgets.rollover` (PRD-04 §2). */
export const BUDGET_ROLLOVERS = ["none", "surplus", "both"] as const;
export type BudgetRollover = (typeof BUDGET_ROLLOVERS)[number];

/**
 * Synced (ADR 18). A spending limit over a set of expense categories per
 * period. A *view* only: it never moves money nor changes the balance.
 * `category_ids` = JSON array of uuids, sorted (one LWW cell). Dates are
 * `YYYY-MM-DD` (Vietnam time).
 */
export const budgets = sqliteTable(
  "budgets",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    icon: text("icon"),
    color: text("color"),
    period: text("period", { enum: BUDGET_PERIODS }).notNull(),
    scope: text("scope", { enum: BUDGET_SCOPES }).notNull(),
    categoryIds: text("category_ids").notNull().default("[]"),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    rollover: text("rollover", { enum: BUDGET_ROLLOVERS })
      .notNull()
      .default("none"),
    alertPct: integer("alert_pct").notNull().default(80),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("budgets_updated_at_idx").on(t.updatedAt),
    check(
      "budgets_period_check",
      sql`${t.period} IN (${inList(BUDGET_PERIODS)})`,
    ),
    check("budgets_scope_check", sql`${t.scope} IN (${inList(BUDGET_SCOPES)})`),
    check(
      "budgets_rollover_check",
      sql`${t.rollover} IN (${inList(BUDGET_ROLLOVERS)})`,
    ),
    check(
      "budgets_alert_pct_check",
      sql`typeof(${t.alertPct}) = 'integer' AND ${t.alertPct} BETWEEN 1 AND 100`,
    ),
    check(
      "budgets_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 18). Limit history of a budget: the limit of period P is the
 * live row with the greatest `effective_from <= P.start`.
 * `id = uuidv5("budget-amount:" + budget_id + ":" + effective_from)` so two
 * devices setting the same period collide on id and LWW resolves it.
 * No FK to `budgets`: sync may deliver rows in any order.
 */
export const budgetAmounts = sqliteTable(
  "budget_amounts",
  {
    id: text("id").primaryKey(),
    budgetId: text("budget_id").notNull(),
    effectiveFrom: text("effective_from").notNull(),
    amount: integer("amount").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("budget_amounts_budget_effective_idx").on(
      t.budgetId,
      t.effectiveFrom,
    ),
    index("budget_amounts_updated_at_idx").on(t.updatedAt),
    check(
      "budget_amounts_amount_check",
      sql`typeof(${t.amount}) = 'integer' AND ${t.amount} > 0`,
    ),
    check(
      "budget_amounts_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/** Allowed values of `loans.direction` (PRD-05 §2). */
export const LOAN_DIRECTIONS = ["lend", "borrow"] as const;
export type LoanDirection = (typeof LOAN_DIRECTIONS)[number];
/** Allowed values of `loan_entries.kind` (PRD-05 §2). */
export const LOAN_ENTRY_KINDS = ["principal", "repayment", "forgive"] as const;
export type LoanEntryKind = (typeof LOAN_ENTRY_KINDS)[number];

/**
 * Synced (ADR 19). Money lent to / borrowed from one person. Changes the
 * balance only (never Thu/Chi, stats or budgets). `due_date` = `YYYY-MM-DD`.
 */
export const loans = sqliteTable(
  "loans",
  {
    id: text("id").primaryKey(),
    direction: text("direction", { enum: LOAN_DIRECTIONS }).notNull(),
    person: text("person").notNull(),
    note: text("note"),
    dueDate: text("due_date"),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("loans_updated_at_idx").on(t.updatedAt),
    check(
      "loans_direction_check",
      sql`${t.direction} IN (${inList(LOAN_DIRECTIONS)})`,
    ),
    check(
      "loans_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 19). One movement of a loan. `principal` = money handed over
 * (lend: out, borrow: in); `repayment` = money coming back (lend: in, borrow:
 * out); `forgive` = debt written off, NO money moves (balance unchanged).
 * `amount` integer VND > 0. No FK to `loans` (sync order).
 */
export const loanEntries = sqliteTable(
  "loan_entries",
  {
    id: text("id").primaryKey(),
    loanId: text("loan_id").notNull(),
    kind: text("kind", { enum: LOAN_ENTRY_KINDS }).notNull(),
    amount: integer("amount").notNull(),
    occurredAt: text("occurred_at").notNull(),
    note: text("note"),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("loan_entries_loan_id_idx").on(t.loanId),
    index("loan_entries_occurred_at_idx").on(t.occurredAt),
    index("loan_entries_updated_at_idx").on(t.updatedAt),
    check(
      "loan_entries_kind_check",
      sql`${t.kind} IN (${inList(LOAN_ENTRY_KINDS)})`,
    ),
    check(
      "loan_entries_amount_check",
      sql`typeof(${t.amount}) = 'integer' AND ${t.amount} > 0`,
    ),
    check(
      "loan_entries_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/** Allowed values of `jars.kind` (PRD-04 v2 §4.1). */
export const JAR_KINDS = ["spend", "saving", "goal"] as const;
export type JarKind = (typeof JAR_KINDS)[number];
/** Allowed values of `jars.status` (PRD-04 v2 §4.6). */
export const JAR_STATUSES = ["active", "reached", "closed"] as const;
export type JarStatus = (typeof JAR_STATUSES)[number];
/** Allowed values of `jar_entries.kind` (PRD-04 v2 §4.3). */
export const JAR_ENTRY_KINDS = [
  "allocate",
  "seed",
  "transfer",
  "release",
] as const;
export type JarEntryKind = (typeof JAR_ENTRY_KINDS)[number];

/**
 * Synced (ADR 20). A "hũ": balance = Σ `jar_entries` − Σ expense of the jar
 * since `start_date` (computed on read, never stored). `kind` `goal` has a
 * parent jar, `target`, `deadline`, `feed_bps` (other kinds: NULL — checked
 * in core). `parent_id` may be NULL for a goal whose parent was deleted
 * (PRD §8 #11). Dates `YYYY-MM-DD` (Vietnam time). No FK (sync order).
 * Goals (ADR 25): `renew_months` 1–36 = recurring every N months (NULL = once);
 * `cycle_start` = anchor of the cycle schedule (NULL = `start_date`).
 */
export const jars = sqliteTable(
  "jars",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    icon: text("icon"),
    color: text("color"),
    kind: text("kind", { enum: JAR_KINDS }).notNull(),
    parentId: text("parent_id"),
    startDate: text("start_date").notNull(),
    target: integer("target"),
    deadline: text("deadline"),
    feedBps: integer("feed_bps"),
    feedMonthly: integer("feed_monthly"),
    renewMonths: integer("renew_months"),
    cycleStart: text("cycle_start"),
    monthlyLimit: integer("monthly_limit"),
    status: text("status", { enum: JAR_STATUSES }).notNull().default("active"),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("jars_updated_at_idx").on(t.updatedAt),
    check("jars_kind_check", sql`${t.kind} IN (${inList(JAR_KINDS)})`),
    check("jars_status_check", sql`${t.status} IN (${inList(JAR_STATUSES)})`),
    check(
      "jars_target_check",
      sql`${t.target} IS NULL OR (typeof(${t.target}) = 'integer' AND ${t.target} > 0)`,
    ),
    check(
      "jars_feed_bps_check",
      sql`${t.feedBps} IS NULL OR (typeof(${t.feedBps}) = 'integer' AND ${t.feedBps} BETWEEN 0 AND 10000)`,
    ),
    check(
      "jars_feed_monthly_check",
      sql`${t.feedMonthly} IS NULL OR (typeof(${t.feedMonthly}) = 'integer' AND ${t.feedMonthly} > 0)`,
    ),
    check(
      "jars_renew_months_check",
      sql`${t.renewMonths} IS NULL OR (typeof(${t.renewMonths}) = 'integer' AND ${t.renewMonths} BETWEEN 1 AND 36)`,
    ),
    check(
      "jars_monthly_limit_check",
      sql`${t.monthlyLimit} IS NULL OR (typeof(${t.monthlyLimit}) = 'integer' AND ${t.monthlyLimit} > 0)`,
    ),
    check("jars_origin_check", sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`),
  ],
);

/**
 * Synced (ADR 20). Which jar an expense category belongs to: ONE row per
 * category, `id = uuidv5("jar-cat:" + category_id)` so two devices
 * assigning the same category collide on id and LWW keeps one. Unassign =
 * soft delete. No FK (sync order).
 */
export const jarCategories = sqliteTable(
  "jar_categories",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id").notNull(),
    jarId: text("jar_id").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    uniqueIndex("jar_categories_category_id_unique").on(t.categoryId),
    index("jar_categories_jar_id_idx").on(t.jarId),
    index("jar_categories_updated_at_idx").on(t.updatedAt),
    check(
      "jar_categories_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 20). Jar ledger: every movement that is NOT an expense.
 * `amount` = signed integer VND, the effect on THIS jar's balance (≠ 0).
 * `allocate`: from income `source_tx_id`, id = uuidv5("jar-alloc:" +
 * source_tx_id + ":" + jar_id) (PRD §8 #9); `transfer`: two rows (−X / +X)
 * sharing `transfer_group`; `seed` / `release`: from / back to "Chưa chia".
 * Never edited in place: soft delete + new row. No FK (sync order).
 */
export const jarEntries = sqliteTable(
  "jar_entries",
  {
    id: text("id").primaryKey(),
    jarId: text("jar_id").notNull(),
    kind: text("kind", { enum: JAR_ENTRY_KINDS }).notNull(),
    amount: integer("amount").notNull(),
    occurredAt: text("occurred_at").notNull(),
    sourceTxId: text("source_tx_id"),
    transferGroup: text("transfer_group"),
    note: text("note"),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("jar_entries_jar_id_idx").on(t.jarId),
    index("jar_entries_source_tx_id_idx").on(t.sourceTxId),
    index("jar_entries_occurred_at_idx").on(t.occurredAt),
    index("jar_entries_updated_at_idx").on(t.updatedAt),
    check(
      "jar_entries_kind_check",
      sql`${t.kind} IN (${inList(JAR_ENTRY_KINDS)})`,
    ),
    check(
      "jar_entries_amount_check",
      sql`typeof(${t.amount}) = 'integer' AND ${t.amount} <> 0`,
    ),
    check(
      "jar_entries_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 20). Income split formula. `category_ids` = JSON array of
 * income category uuids, sorted (one LWW cell); `[]` = the default rule.
 * `lines` = JSON `[{"jar_id","kind","value"?}]` in priority order (format:
 * `serializeIncomeRuleLines` in core). `auto_apply` 0/1, unused in v1.
 */
export const incomeRules = sqliteTable(
  "income_rules",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    categoryIds: text("category_ids").notNull().default("[]"),
    lines: text("lines").notNull(),
    autoApply: integer("auto_apply").notNull().default(0),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("income_rules_updated_at_idx").on(t.updatedAt),
    check(
      "income_rules_auto_apply_check",
      sql`typeof(${t.autoApply}) = 'integer' AND ${t.autoApply} IN (0, 1)`,
    ),
    check(
      "income_rules_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 20). Rare exception: one transaction counted in another jar
 * than its category's (PRD §4.5). ONE row per transaction, `id =
 * uuidv5("jar-ovr:" + transaction_id)`; clear = soft delete. Keeps the
 * `transactions` table and its Sheet tab unchanged. No FK (sync order).
 */
export const jarOverrides = sqliteTable(
  "jar_overrides",
  {
    id: text("id").primaryKey(),
    transactionId: text("transaction_id").notNull(),
    jarId: text("jar_id").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    uniqueIndex("jar_overrides_transaction_id_unique").on(t.transactionId),
    index("jar_overrides_jar_id_idx").on(t.jarId),
    index("jar_overrides_updated_at_idx").on(t.updatedAt),
    check(
      "jar_overrides_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/** Allowed values of `investments.asset` (PRD-06 §2; more kinds later). */
export const INVESTMENT_ASSETS = ["gold", "silver"] as const;
export type InvestmentAsset = (typeof INVESTMENT_ASSETS)[number];
/** Allowed values of `investments.product` / `asset_prices.product` (PRD-06 §2). */
export const INVESTMENT_PRODUCTS = [
  "ring",
  "sjc",
  "silver_1l",
  "silver_5l",
  "silver_10l",
  "silver_500g",
  "silver_1kg",
] as const;
export type InvestmentProduct = (typeof INVESTMENT_PRODUCTS)[number];
/** Allowed values of `investments.provider` / `asset_prices.provider` (PRD-06 §5). */
export const INVESTMENT_PROVIDERS = [
  "phuquy",
  "pnj",
  "btmc",
  "ancarat",
] as const;
export type InvestmentProvider = (typeof INVESTMENT_PROVIDERS)[number];
/** Allowed values of `investment_entries.kind` (PRD-06 §3). */
export const INVESTMENT_ENTRY_KINDS = ["buy", "sell"] as const;
export type InvestmentEntryKind = (typeof INVESTMENT_ENTRY_KINDS)[number];

/**
 * Synced (ADR 21). A "vị thế": one product at one shop (the shop whose
 * price values it, never another one). Held quantity, average cost and
 * value are computed on read from `investment_entries` + `asset_prices`.
 */
export const investments = sqliteTable(
  "investments",
  {
    id: text("id").primaryKey(),
    asset: text("asset", { enum: INVESTMENT_ASSETS }).notNull(),
    product: text("product", { enum: INVESTMENT_PRODUCTS }).notNull(),
    provider: text("provider", { enum: INVESTMENT_PROVIDERS }).notNull(),
    name: text("name").notNull(),
    note: text("note"),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("investments_updated_at_idx").on(t.updatedAt),
    check(
      "investments_asset_check",
      sql`${t.asset} IN (${inList(INVESTMENT_ASSETS)})`,
    ),
    check(
      "investments_product_check",
      sql`${t.product} IN (${inList(INVESTMENT_PRODUCTS)})`,
    ),
    check(
      "investments_provider_check",
      sql`${t.provider} IN (${inList(INVESTMENT_PROVIDERS)})`,
    ),
    check(
      "investments_asset_product_check",
      sql`(${t.asset} = 'gold' AND ${t.product} IN ('ring', 'sjc')) OR (${t.asset} = 'silver' AND ${t.product} IN ('silver_1l', 'silver_5l', 'silver_10l', 'silver_500g', 'silver_1kg'))`,
    ),
    check(
      "investments_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 21). One buy / sell of a position. `qty_milli` = thousandths
 * of a "chỉ" (1 chỉ = 1000, 1 lượng = 10000), integer > 0; `amount` =
 * integer VND > 0 paid (buy) or received (sell). Changes the cash balance
 * only (`investNet`), never Thu/Chi. No FK to `investments` (sync order).
 */
export const investmentEntries = sqliteTable(
  "investment_entries",
  {
    id: text("id").primaryKey(),
    investmentId: text("investment_id").notNull(),
    kind: text("kind", { enum: INVESTMENT_ENTRY_KINDS }).notNull(),
    qtyMilli: integer("qty_milli").notNull(),
    amount: integer("amount").notNull(),
    occurredAt: text("occurred_at").notNull(),
    note: text("note"),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("investment_entries_investment_id_idx").on(t.investmentId),
    index("investment_entries_occurred_at_idx").on(t.occurredAt),
    index("investment_entries_updated_at_idx").on(t.updatedAt),
    check(
      "investment_entries_kind_check",
      sql`${t.kind} IN (${inList(INVESTMENT_ENTRY_KINDS)})`,
    ),
    check(
      "investment_entries_qty_milli_check",
      sql`typeof(${t.qtyMilli}) = 'integer' AND ${t.qtyMilli} > 0`,
    ),
    check(
      "investment_entries_amount_check",
      sql`typeof(${t.amount}) = 'integer' AND ${t.amount} > 0`,
    ),
    check(
      "investment_entries_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 21). End-of-day price of one product at one shop, VND per
 * chỉ (integers > 0). `id = uuidv5("price:" + provider + ":" + product +
 * ":" + date)` (`assetPriceId` in core): two devices writing the same day
 * collide on id and LWW keeps one. `date` = `YYYY-MM-DD` Vietnam time.
 * Overwritten during the day by a newer fetch (`fetched_at`).
 */
export const assetPrices = sqliteTable(
  "asset_prices",
  {
    id: text("id").primaryKey(),
    provider: text("provider", { enum: INVESTMENT_PROVIDERS }).notNull(),
    product: text("product", { enum: INVESTMENT_PRODUCTS }).notNull(),
    date: text("date").notNull(),
    buy: integer("buy").notNull(),
    sell: integer("sell").notNull(),
    fetchedAt: text("fetched_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: RECORD_ORIGINS }).notNull(),
  },
  (t) => [
    index("asset_prices_provider_product_date_idx").on(
      t.provider,
      t.product,
      t.date,
    ),
    index("asset_prices_updated_at_idx").on(t.updatedAt),
    check(
      "asset_prices_provider_check",
      sql`${t.provider} IN (${inList(INVESTMENT_PROVIDERS)})`,
    ),
    check(
      "asset_prices_product_check",
      sql`${t.product} IN (${inList(INVESTMENT_PRODUCTS)})`,
    ),
    check(
      "asset_prices_buy_check",
      sql`typeof(${t.buy}) = 'integer' AND ${t.buy} > 0`,
    ),
    check(
      "asset_prices_sell_check",
      sql`typeof(${t.sell}) = 'integer' AND ${t.sell} > 0`,
    ),
    check(
      "asset_prices_origin_check",
      sql`${t.origin} IN (${inList(RECORD_ORIGINS)})`,
    ),
  ],
);

/** Local-only key/value store (device_id, last_sync_at, …). Never synced. */
export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type TransactionRow = typeof transactions.$inferSelect;
export type NewTransactionRow = typeof transactions.$inferInsert;
export type BalanceCheckpointRow = typeof balanceCheckpoints.$inferSelect;
export type NewBalanceCheckpointRow = typeof balanceCheckpoints.$inferInsert;
export type BudgetRow = typeof budgets.$inferSelect;
export type NewBudgetRow = typeof budgets.$inferInsert;
export type BudgetAmountRow = typeof budgetAmounts.$inferSelect;
export type NewBudgetAmountRow = typeof budgetAmounts.$inferInsert;
export type LoanRow = typeof loans.$inferSelect;
export type NewLoanRow = typeof loans.$inferInsert;
export type LoanEntryRow = typeof loanEntries.$inferSelect;
export type NewLoanEntryRow = typeof loanEntries.$inferInsert;
export type JarRow = typeof jars.$inferSelect;
export type NewJarRow = typeof jars.$inferInsert;
export type JarCategoryRow = typeof jarCategories.$inferSelect;
export type NewJarCategoryRow = typeof jarCategories.$inferInsert;
export type JarEntryRow = typeof jarEntries.$inferSelect;
export type NewJarEntryRow = typeof jarEntries.$inferInsert;
export type IncomeRuleRow = typeof incomeRules.$inferSelect;
export type NewIncomeRuleRow = typeof incomeRules.$inferInsert;
export type JarOverrideRow = typeof jarOverrides.$inferSelect;
export type NewJarOverrideRow = typeof jarOverrides.$inferInsert;
export type InvestmentRow = typeof investments.$inferSelect;
export type NewInvestmentRow = typeof investments.$inferInsert;
export type InvestmentEntryRow = typeof investmentEntries.$inferSelect;
export type NewInvestmentEntryRow = typeof investmentEntries.$inferInsert;
export type AssetPriceRow = typeof assetPrices.$inferSelect;
export type NewAssetPriceRow = typeof assetPrices.$inferInsert;
export type MetaRow = typeof meta.$inferSelect;
export type NewMetaRow = typeof meta.$inferInsert;

export * from "./schema-jar-plans";
