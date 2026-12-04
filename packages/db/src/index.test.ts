import { getTableColumns, getTableName } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  ASSET_PRICE_SYNC_COLUMNS,
  assetPrices,
  balanceCheckpoints,
  CATEGORY_SYNC_COLUMNS,
  CHECKPOINT_SYNC_COLUMNS,
  categories,
  GOAL_CYCLE_MARK_SYNC_COLUMNS,
  goalCycleMarks,
  INCOME_RULE_SYNC_COLUMNS,
  INVESTMENT_ENTRY_SYNC_COLUMNS,
  INVESTMENT_SYNC_COLUMNS,
  incomeRules,
  investmentEntries,
  investments,
  JAR_BILL_MARK_SYNC_COLUMNS,
  JAR_BILL_SYNC_COLUMNS,
  JAR_CATEGORY_SYNC_COLUMNS,
  JAR_ENTRY_SYNC_COLUMNS,
  JAR_OVERRIDE_SYNC_COLUMNS,
  JAR_SYNC_COLUMNS,
  jarBillMarks,
  jarBills,
  jarCategories,
  jarEntries,
  jarOverrides,
  jars,
  meta,
  SYNCED_TABLES,
  TABLES,
  type TableName,
  TRANSACTION_SYNC_COLUMNS,
  transactions,
} from "./index";

const sqlNames = (table: Parameters<typeof getTableColumns>[0]) =>
  Object.values(getTableColumns(table)).map((c) => c.name);

describe("@jars/db exports", () => {
  it("TABLES match the Drizzle table names", () => {
    const names: TableName[] = [
      TABLES.CATEGORIES,
      TABLES.TRANSACTIONS,
      TABLES.META,
      TABLES.BALANCE_CHECKPOINTS,
    ];
    expect(names).toEqual([
      getTableName(categories),
      getTableName(transactions),
      getTableName(meta),
      getTableName(balanceCheckpoints),
    ]);
  });

  it("SYNCED_TABLES excludes the local-only meta table and the budgets tables (J-02)", () => {
    expect(SYNCED_TABLES).toEqual([
      "categories",
      "transactions",
      "balance_checkpoints",
      "loans",
      "loan_entries",
      "jars",
      "jar_categories",
      "jar_entries",
      "income_rules",
      "jar_overrides",
      "investments",
      "investment_entries",
      "asset_prices",
      "jar_bills",
      "jar_bill_marks",
      "goal_cycle_marks",
    ]);
    expect(SYNCED_TABLES).not.toContain(TABLES.META);
    // PRD-04 v2 §11 Q1: tables kept, no longer synced
    expect(SYNCED_TABLES).not.toContain(TABLES.BUDGETS);
    expect(SYNCED_TABLES).not.toContain(TABLES.BUDGET_AMOUNTS);
  });

  it("every transaction sync column exists on the table, no duplicates", () => {
    const cols = sqlNames(transactions);
    for (const c of TRANSACTION_SYNC_COLUMNS) expect(cols).toContain(c);
    expect(new Set(TRANSACTION_SYNC_COLUMNS).size).toBe(
      TRANSACTION_SYNC_COLUMNS.length,
    );
    // sheet columns E–L, exact order (sync-protocol §2)
    expect([...TRANSACTION_SYNC_COLUMNS]).toEqual([
      "id",
      "category_id",
      "occurred_at",
      "amount",
      "updated_at",
      "deleted_at",
      "origin",
      "note",
    ]);
  });

  it("category sync columns are exactly the table's columns", () => {
    expect([...CATEGORY_SYNC_COLUMNS].sort()).toEqual(
      sqlNames(categories).sort(),
    );
  });

  it("checkpoint sync columns are exactly the table's columns, sheet order", () => {
    expect([...CHECKPOINT_SYNC_COLUMNS].sort()).toEqual(
      sqlNames(balanceCheckpoints).sort(),
    );
    // sheet columns D–J (sync-protocol §2)
    expect([...CHECKPOINT_SYNC_COLUMNS]).toEqual([
      "id",
      "at",
      "amount",
      "updated_at",
      "deleted_at",
      "origin",
      "note",
    ]);
  });

  it("jar tables (ADR 20): sync columns are exactly the table's columns, synced", () => {
    const pairs = [
      [jars, JAR_SYNC_COLUMNS],
      [jarCategories, JAR_CATEGORY_SYNC_COLUMNS],
      [jarEntries, JAR_ENTRY_SYNC_COLUMNS],
      [incomeRules, INCOME_RULE_SYNC_COLUMNS],
      [jarOverrides, JAR_OVERRIDE_SYNC_COLUMNS],
    ] as const;
    for (const [table, cols] of pairs) {
      expect([...cols].sort()).toEqual(sqlNames(table).sort());
      expect(new Set(cols).size).toBe(cols.length);
      expect(sqlNames(table)).toEqual(
        expect.arrayContaining(["id", "updated_at", "deleted_at", "origin"]),
      );
      expect(SYNCED_TABLES).toContain(getTableName(table));
    }
    expect([
      TABLES.JARS,
      TABLES.JAR_CATEGORIES,
      TABLES.JAR_ENTRIES,
      TABLES.INCOME_RULES,
      TABLES.JAR_OVERRIDES,
    ]).toEqual(pairs.map(([t]) => getTableName(t)));
  });

  it("investment tables (ADR 21): sync columns are exactly the table's columns, synced", () => {
    const pairs = [
      [investments, INVESTMENT_SYNC_COLUMNS],
      [investmentEntries, INVESTMENT_ENTRY_SYNC_COLUMNS],
      [assetPrices, ASSET_PRICE_SYNC_COLUMNS],
    ] as const;
    for (const [table, cols] of pairs) {
      expect([...cols].sort()).toEqual(sqlNames(table).sort());
      expect(new Set(cols).size).toBe(cols.length);
      expect(sqlNames(table)).toEqual(
        expect.arrayContaining(["id", "updated_at", "deleted_at", "origin"]),
      );
      expect(SYNCED_TABLES).toContain(getTableName(table));
    }
    expect([
      TABLES.INVESTMENTS,
      TABLES.INVESTMENT_ENTRIES,
      TABLES.ASSET_PRICES,
    ]).toEqual(pairs.map(([t]) => getTableName(t)));
  });

  it("bảng khoản cố định / bỏ qua kỳ (ADR 24–25): cột đồng bộ đúng cột bảng, theo thứ tự sync-protocol, có đồng bộ", () => {
    const pairs = [
      [jarBills, JAR_BILL_SYNC_COLUMNS],
      [jarBillMarks, JAR_BILL_MARK_SYNC_COLUMNS],
      [goalCycleMarks, GOAL_CYCLE_MARK_SYNC_COLUMNS],
    ] as const;
    for (const [table, cols] of pairs) {
      expect([...cols].sort()).toEqual(sqlNames(table).sort());
      expect(new Set(cols).size).toBe(cols.length);
      expect(SYNCED_TABLES).toContain(getTableName(table));
      expect(cols.slice(-3)).toEqual(["updated_at", "deleted_at", "origin"]);
    }
    expect([...JAR_BILL_SYNC_COLUMNS]).toEqual([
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
    ]);
    expect(JAR_BILL_MARK_SYNC_COLUMNS.slice(0, 5)).toEqual([
      "id",
      "bill_id",
      "month",
      "kind",
      "transaction_id",
    ]);
    expect(GOAL_CYCLE_MARK_SYNC_COLUMNS.slice(0, 5)).toEqual([
      "id",
      "jar_id",
      "cycle_start",
      "cycle_deadline",
      "kind",
    ]);
    expect([
      TABLES.JAR_BILLS,
      TABLES.JAR_BILL_MARKS,
      TABLES.GOAL_CYCLE_MARKS,
    ]).toEqual(pairs.map(([t]) => getTableName(t)));
  });

  it("every synced table carries the 4 sync columns", () => {
    for (const t of [categories, transactions, balanceCheckpoints]) {
      expect(sqlNames(t)).toEqual(
        expect.arrayContaining(["id", "updated_at", "deleted_at", "origin"]),
      );
    }
  });
});
