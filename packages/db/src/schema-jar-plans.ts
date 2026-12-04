import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

/** Allowed values of the `origin` sync column (same list as schema.ts). */
const ORIGINS = ["web", "android", "import"] as const;

/** Allowed values of `jar_bill_marks.kind` (PRD-07 §3.2). */
export const JAR_BILL_MARK_KINDS = ["paid", "skip"] as const;
export type JarBillMarkKind = (typeof JAR_BILL_MARK_KINDS)[number];

/** Allowed values of `goal_cycle_marks.kind` (PRD-08 §2.4). */
export const GOAL_CYCLE_MARK_KINDS = ["skip"] as const;
export type GoalCycleMarkKind = (typeof GOAL_CYCLE_MARK_KINDS)[number];

const inList = (values: readonly string[]) =>
  sql.raw(values.map((v) => `'${v}'`).join(", "));

const MONTH_GLOB = "[0-9][0-9][0-9][0-9]-[0-1][0-9]";
const DATE_GLOB = "[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]";

/**
 * Synced (ADR 24). A fixed monthly bill of a `spend` jar (PRD-07): money
 * "held" for the current month until marked paid. Never moves money.
 * `due_day` 1–31 (short months → last day). `start_month` / `end_month`
 * `YYYY-MM` (end optional). No FK (sync order).
 */
export const jarBills = sqliteTable(
  "jar_bills",
  {
    id: text("id").primaryKey(),
    jarId: text("jar_id").notNull(),
    name: text("name").notNull(),
    amount: integer("amount").notNull(),
    dueDay: integer("due_day").notNull(),
    categoryId: text("category_id"),
    startMonth: text("start_month").notNull(),
    endMonth: text("end_month"),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: ORIGINS }).notNull(),
  },
  (t) => [
    index("jar_bills_jar_id_idx").on(t.jarId),
    index("jar_bills_updated_at_idx").on(t.updatedAt),
    check(
      "jar_bills_amount_check",
      sql`typeof(${t.amount}) = 'integer' AND ${t.amount} > 0`,
    ),
    check(
      "jar_bills_due_day_check",
      sql`typeof(${t.dueDay}) = 'integer' AND ${t.dueDay} BETWEEN 1 AND 31`,
    ),
    check(
      "jar_bills_months_check",
      sql`${t.startMonth} GLOB ${sql.raw(`'${MONTH_GLOB}'`)} AND (${t.endMonth} IS NULL OR (${t.endMonth} GLOB ${sql.raw(`'${MONTH_GLOB}'`)} AND ${t.endMonth} >= ${t.startMonth}))`,
    ),
    check("jar_bills_origin_check", sql`${t.origin} IN (${inList(ORIGINS)})`),
  ],
);

/**
 * Synced (ADR 24). One fact about a bill in one month. `paid`: the expense
 * `transaction_id` counts for the bill, `id = uuidv5("bill-paid:" +
 * transaction_id)` (one transaction → one bill). `skip`: no payment this
 * month, `id = uuidv5("bill-skip:" + bill_id + ":" + month)`. Amount paid is
 * read from the live transaction, never stored. Unmark = soft delete.
 */
export const jarBillMarks = sqliteTable(
  "jar_bill_marks",
  {
    id: text("id").primaryKey(),
    billId: text("bill_id").notNull(),
    month: text("month").notNull(),
    kind: text("kind", { enum: JAR_BILL_MARK_KINDS }).notNull(),
    transactionId: text("transaction_id"),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: ORIGINS }).notNull(),
  },
  (t) => [
    index("jar_bill_marks_bill_month_idx").on(t.billId, t.month),
    index("jar_bill_marks_transaction_id_idx").on(t.transactionId),
    index("jar_bill_marks_updated_at_idx").on(t.updatedAt),
    check(
      "jar_bill_marks_kind_check",
      sql`${t.kind} IN (${inList(JAR_BILL_MARK_KINDS)})`,
    ),
    check(
      "jar_bill_marks_tx_check",
      sql`(${t.kind} = 'paid') = (${t.transactionId} IS NOT NULL)`,
    ),
    check(
      "jar_bill_marks_month_check",
      sql`${t.month} GLOB ${sql.raw(`'${MONTH_GLOB}'`)}`,
    ),
    check(
      "jar_bill_marks_origin_check",
      sql`${t.origin} IN (${inList(ORIGINS)})`,
    ),
  ],
);

/**
 * Synced (ADR 25). Skipped cycle of a recurring goal (PRD-08 §2.4), tied to
 * the goal's anchor: `id = uuidv5("goal-skip:" + jar_id + ":" + cycle_start
 * + ":" + cycle_deadline)`. Effective only while `cycle_start` equals the
 * goal's current anchor and the cycle has no expense. Unskip = soft delete.
 */
export const goalCycleMarks = sqliteTable(
  "goal_cycle_marks",
  {
    id: text("id").primaryKey(),
    jarId: text("jar_id").notNull(),
    cycleStart: text("cycle_start").notNull(),
    cycleDeadline: text("cycle_deadline").notNull(),
    kind: text("kind", { enum: GOAL_CYCLE_MARK_KINDS }).notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
    origin: text("origin", { enum: ORIGINS }).notNull(),
  },
  (t) => [
    index("goal_cycle_marks_jar_id_idx").on(t.jarId),
    index("goal_cycle_marks_updated_at_idx").on(t.updatedAt),
    check(
      "goal_cycle_marks_kind_check",
      sql`${t.kind} IN (${inList(GOAL_CYCLE_MARK_KINDS)})`,
    ),
    check(
      "goal_cycle_marks_dates_check",
      sql`${t.cycleStart} GLOB ${sql.raw(`'${DATE_GLOB}'`)} AND ${t.cycleDeadline} GLOB ${sql.raw(`'${DATE_GLOB}'`)} AND ${t.cycleDeadline} >= ${t.cycleStart}`,
    ),
    check(
      "goal_cycle_marks_origin_check",
      sql`${t.origin} IN (${inList(ORIGINS)})`,
    ),
  ],
);

export type JarBillRow = typeof jarBills.$inferSelect;
export type NewJarBillRow = typeof jarBills.$inferInsert;
export type JarBillMarkRow = typeof jarBillMarks.$inferSelect;
export type NewJarBillMarkRow = typeof jarBillMarks.$inferInsert;
export type GoalCycleMarkRow = typeof goalCycleMarks.$inferSelect;
export type NewGoalCycleMarkRow = typeof goalCycleMarks.$inferInsert;
