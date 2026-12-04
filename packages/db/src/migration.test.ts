import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { categories, type NewCategory, type NewTransactionRow } from "./index";
import { migrationsFolder } from "./node";

const NOW = "2026-11-15T01:00:00.000Z";

const cat = (over: Partial<NewCategory> = {}): NewCategory => ({
  id: crypto.randomUUID(),
  name: "Ăn uống",
  type: "expense",
  updatedAt: NOW,
  origin: "web",
  ...over,
});

const txn = (
  categoryId: string,
  over: Partial<NewTransactionRow> = {},
): NewTransactionRow => ({
  id: crypto.randomUUID(),
  occurredAt: "2026-11-14T08:56:00+07:00",
  categoryId,
  amount: 28000,
  updatedAt: NOW,
  origin: "web",
  ...over,
});

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle>;

function insertCategory(c: NewCategory) {
  sqlite
    .prepare(
      "INSERT INTO categories (id, name, type, updated_at, deleted_at, origin) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(c.id, c.name, c.type, c.updatedAt, c.deletedAt ?? null, c.origin);
}

function insertTxn(t: NewTransactionRow) {
  sqlite
    .prepare(
      "INSERT INTO transactions (id, occurred_at, category_id, amount, note, updated_at, origin) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      t.id,
      t.occurredAt,
      t.categoryId,
      t.amount,
      t.note ?? null,
      t.updatedAt,
      t.origin,
    );
}

beforeEach(() => {
  sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  db = drizzle(sqlite);
  migrate(db, { migrationsFolder });
});

describe("initial migration", () => {
  it("creates every table and the migrations journal", () => {
    const tables = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .pluck()
      .all();
    expect(tables).toEqual([
      "__drizzle_migrations",
      "asset_prices",
      "balance_checkpoints",
      "budget_amounts",
      "budgets",
      "categories",
      "goal_cycle_marks",
      "income_rules",
      "investment_entries",
      "investments",
      "jar_bill_marks",
      "jar_bills",
      "jar_categories",
      "jar_entries",
      "jar_overrides",
      "jars",
      "loan_entries",
      "loans",
      "meta",
      "transactions",
    ]);
  });

  it("creates the expected indexes", () => {
    const rows = sqlite
      .prepare(
        "SELECT name, tbl_name AS tbl, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name",
      )
      .all() as { name: string; tbl: string; sql: string }[];
    expect(rows.map((r) => [r.tbl, r.name])).toEqual([
      ["asset_prices", "asset_prices_provider_product_date_idx"],
      ["asset_prices", "asset_prices_updated_at_idx"],
      ["balance_checkpoints", "balance_checkpoints_at_idx"],
      ["balance_checkpoints", "balance_checkpoints_updated_at_idx"],
      ["budget_amounts", "budget_amounts_budget_effective_idx"],
      ["budget_amounts", "budget_amounts_updated_at_idx"],
      ["budgets", "budgets_updated_at_idx"],
      ["categories", "categories_name_live_unique"],
      ["categories", "categories_updated_at_idx"],
      ["goal_cycle_marks", "goal_cycle_marks_jar_id_idx"],
      ["goal_cycle_marks", "goal_cycle_marks_updated_at_idx"],
      ["income_rules", "income_rules_updated_at_idx"],
      ["investment_entries", "investment_entries_investment_id_idx"],
      ["investment_entries", "investment_entries_occurred_at_idx"],
      ["investment_entries", "investment_entries_updated_at_idx"],
      ["investments", "investments_updated_at_idx"],
      ["jar_bill_marks", "jar_bill_marks_bill_month_idx"],
      ["jar_bill_marks", "jar_bill_marks_transaction_id_idx"],
      ["jar_bill_marks", "jar_bill_marks_updated_at_idx"],
      ["jar_bills", "jar_bills_jar_id_idx"],
      ["jar_bills", "jar_bills_updated_at_idx"],
      ["jar_categories", "jar_categories_category_id_unique"],
      ["jar_categories", "jar_categories_jar_id_idx"],
      ["jar_categories", "jar_categories_updated_at_idx"],
      ["jar_entries", "jar_entries_jar_id_idx"],
      ["jar_entries", "jar_entries_occurred_at_idx"],
      ["jar_entries", "jar_entries_source_tx_id_idx"],
      ["jar_entries", "jar_entries_updated_at_idx"],
      ["jar_overrides", "jar_overrides_jar_id_idx"],
      ["jar_overrides", "jar_overrides_transaction_id_unique"],
      ["jar_overrides", "jar_overrides_updated_at_idx"],
      ["jars", "jars_updated_at_idx"],
      ["loan_entries", "loan_entries_loan_id_idx"],
      ["loan_entries", "loan_entries_occurred_at_idx"],
      ["loan_entries", "loan_entries_updated_at_idx"],
      ["loans", "loans_updated_at_idx"],
      ["transactions", "transactions_category_id_idx"],
      ["transactions", "transactions_occurred_at_idx"],
      ["transactions", "transactions_updated_at_idx"],
    ]);
    const unique = rows.find((r) => r.name === "categories_name_live_unique");
    expect(unique?.sql).toMatch(/CREATE UNIQUE INDEX/);
    expect(unique?.sql).toMatch(/deleted_at"? IS NULL/);
  });

  it("round-trips rows through Drizzle", () => {
    const c = cat();
    db.insert(categories).values(c).run();
    const [row] = db.select().from(categories).all();
    expect(row).toMatchObject({
      id: c.id,
      name: c.name,
      sortOrder: 0,
      icon: null,
      deletedAt: null,
    });
  });
});

describe("constraints", () => {
  it("enforces the transactions.category_id foreign key", () => {
    expect(() => insertTxn(txn(crypto.randomUUID()))).toThrow(
      /FOREIGN KEY constraint failed/,
    );
    const c = cat();
    insertCategory(c);
    expect(() => insertTxn(txn(c.id))).not.toThrow();
  });

  it("rejects NULL in NOT NULL columns", () => {
    const c = cat();
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO categories (id, name, type, updated_at, origin) VALUES (?, NULL, 'expense', ?, 'web')",
        )
        .run(c.id, NOW),
    ).toThrow(/NOT NULL constraint failed: categories.name/);
    insertCategory(c);
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO transactions (id, occurred_at, category_id, amount, updated_at, origin) VALUES (?, ?, ?, NULL, ?, 'web')",
        )
        .run(crypto.randomUUID(), "2026-11-14T08:56:00+07:00", c.id, NOW),
    ).toThrow(/NOT NULL constraint failed: transactions.amount/);
    expect(() =>
      sqlite.prepare("INSERT INTO meta (key, value) VALUES ('k', NULL)").run(),
    ).toThrow(/NOT NULL constraint failed: meta.value/);
  });

  it("rejects amount <= 0 and non-integer amounts", () => {
    const c = cat();
    insertCategory(c);
    for (const amount of [0, -1000, 1.5]) {
      expect(() => insertTxn(txn(c.id, { amount }))).toThrow(
        /CHECK constraint failed/,
      );
    }
    expect(() => insertTxn(txn(c.id, { amount: 1 }))).not.toThrow();
  });

  it("rejects unknown category type and origin", () => {
    expect(() => insertCategory(cat({ type: "foo" as "income" }))).toThrow(
      /CHECK constraint failed/,
    );
    expect(() => insertCategory(cat({ origin: "ios" as "web" }))).toThrow(
      /CHECK constraint failed/,
    );
    const c = cat();
    insertCategory(c);
    expect(() => insertTxn(txn(c.id, { origin: "ios" as "web" }))).toThrow(
      /CHECK constraint failed/,
    );
  });

  it("keeps category names unique only among live rows", () => {
    insertCategory(cat({ name: "Cafe" }));
    expect(() => insertCategory(cat({ name: "Cafe" }))).toThrow(
      /UNIQUE constraint failed/,
    );

    insertCategory(cat({ name: "Xăng", deletedAt: NOW }));
    expect(() => insertCategory(cat({ name: "Xăng" }))).not.toThrow();
    // Several soft-deleted rows may share a name too.
    expect(() =>
      insertCategory(cat({ name: "Xăng", deletedAt: NOW })),
    ).not.toThrow();
  });

  it("defaults sort_order to 0", () => {
    const c = cat();
    insertCategory(c);
    expect(
      sqlite
        .prepare("SELECT sort_order FROM categories WHERE id = ?")
        .pluck()
        .get(c.id),
    ).toBe(0);
  });
});

describe("balance_checkpoints (migration 0001)", () => {
  const insertCheckpoint = (amount: unknown, origin = "web") =>
    sqlite
      .prepare(
        "INSERT INTO balance_checkpoints (id, at, amount, note, updated_at, origin) VALUES (?, ?, ?, NULL, ?, ?)",
      )
      .run(
        crypto.randomUUID(),
        "2026-11-01T00:00:00+07:00",
        amount,
        NOW,
        origin,
      );

  it("accepts positive, zero and negative integer amounts", () => {
    for (const amount of [134137924, 0, -250000]) {
      expect(() => insertCheckpoint(amount)).not.toThrow();
    }
  });

  it("rejects non-integer amounts and unknown origins", () => {
    for (const amount of [1.5, "abc"]) {
      expect(() => insertCheckpoint(amount)).toThrow(/CHECK constraint failed/);
    }
    expect(() => insertCheckpoint(1000, "ios")).toThrow(
      /CHECK constraint failed/,
    );
  });

  it("is applied on top of an existing 0000 database without touching its rows", () => {
    // a migrations folder frozen at 0000 (= the v1 database)
    const dir = mkdtempSync(join(tmpdir(), "jars-mig-"));
    mkdirSync(join(dir, "meta"));
    copyFileSync(
      join(migrationsFolder, "0000_init.sql"),
      join(dir, "0000_init.sql"),
    );
    const journal = JSON.parse(
      readFileSync(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    ) as { entries: unknown[] };
    writeFileSync(
      join(dir, "meta/_journal.json"),
      JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }),
    );
    const old = new Database(":memory:");
    old.pragma("foreign_keys = ON");
    const oldDb = drizzle(old);
    migrate(oldDb, { migrationsFolder: dir });
    old
      .prepare(
        "INSERT INTO categories (id, name, type, updated_at, origin) VALUES ('c1', 'Cafe', 'expense', ?, 'web')",
      )
      .run(NOW);
    expect(() =>
      old.prepare("SELECT count(*) FROM balance_checkpoints").get(),
    ).toThrow(/no such table/);

    migrate(oldDb, { migrationsFolder });
    expect(
      old.prepare("SELECT count(*) FROM balance_checkpoints").pluck().get(),
    ).toBe(0);
    expect(old.prepare("SELECT name FROM categories").pluck().all()).toEqual([
      "Cafe",
    ]);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("budgets / budget_amounts / loans / loan_entries (migration 0002)", () => {
  const CHECK = /CHECK constraint failed/;
  const insertBudget = (over: Record<string, unknown> = {}) => {
    const r = {
      period: "month",
      scope: "include",
      rollover: "none",
      alert_pct: 80,
      origin: "web",
      ...over,
    };
    return sqlite
      .prepare(
        "INSERT INTO budgets (id, name, period, scope, start_date, rollover, alert_pct, updated_at, origin) VALUES (?, 'Ăn uống', ?, ?, '2026-11-01', ?, ?, ?, ?)",
      )
      .run(
        crypto.randomUUID(),
        r.period,
        r.scope,
        r.rollover,
        r.alert_pct,
        NOW,
        r.origin,
      );
  };
  const insertAmount = (amount: unknown) =>
    sqlite
      .prepare(
        "INSERT INTO budget_amounts (id, budget_id, effective_from, amount, updated_at, origin) VALUES (?, ?, '2026-11-01', ?, ?, 'web')",
      )
      .run(crypto.randomUUID(), crypto.randomUUID(), amount, NOW);
  const insertLoan = (direction: string) =>
    sqlite
      .prepare(
        "INSERT INTO loans (id, direction, person, updated_at, origin) VALUES (?, ?, 'Chị A', ?, 'web')",
      )
      .run(crypto.randomUUID(), direction, NOW);
  const insertEntry = (kind: string, amount: unknown) =>
    sqlite
      .prepare(
        "INSERT INTO loan_entries (id, loan_id, kind, amount, occurred_at, updated_at, origin) VALUES (?, ?, ?, ?, '2026-11-10T22:07:00+07:00', ?, 'web')",
      )
      .run(crypto.randomUUID(), crypto.randomUUID(), kind, amount, NOW);

  it("budgets: defaults and enum / range checks", () => {
    insertBudget();
    expect(
      sqlite
        .prepare(
          "SELECT category_ids, rollover, alert_pct, sort_order FROM budgets",
        )
        .get(),
    ).toEqual({
      category_ids: "[]",
      rollover: "none",
      alert_pct: 80,
      sort_order: 0,
    });
    expect(() => insertBudget({ period: "day" })).toThrow(CHECK);
    expect(() => insertBudget({ scope: "some" })).toThrow(CHECK);
    expect(() => insertBudget({ rollover: "deficit" })).toThrow(CHECK);
    expect(() => insertBudget({ alert_pct: 0 })).toThrow(CHECK);
    expect(() => insertBudget({ alert_pct: 101 })).toThrow(CHECK);
    expect(() => insertBudget({ alert_pct: 80.5 })).toThrow(CHECK);
    expect(() => insertBudget({ origin: "ios" })).toThrow(CHECK);
  });

  it("budget_amounts: integer VND > 0 only", () => {
    for (const a of [0, -1, 1.5]) expect(() => insertAmount(a)).toThrow(CHECK);
    expect(() => insertAmount(950_000)).not.toThrow();
  });

  it("loans and loan_entries: enums and integer amount > 0", () => {
    expect(() => insertLoan("lend")).not.toThrow();
    expect(() => insertLoan("borrow")).not.toThrow();
    expect(() => insertLoan("give")).toThrow(CHECK);
    for (const k of ["principal", "repayment", "forgive"])
      expect(() => insertEntry(k, 1_000)).not.toThrow();
    expect(() => insertEntry("interest", 1_000)).toThrow(CHECK);
    for (const a of [0, -5, 2.5])
      expect(() => insertEntry("principal", a)).toThrow(CHECK);
  });
});

describe("jars / jar_categories / jar_entries / income_rules / jar_overrides (migration 0003)", () => {
  const CHECK = /CHECK constraint failed/;
  const insertJar = (over: Record<string, unknown> = {}) => {
    const r = {
      kind: "spend",
      status: "active",
      target: null,
      feed_bps: null,
      origin: "web",
      ...over,
    };
    return sqlite
      .prepare(
        "INSERT INTO jars (id, name, kind, start_date, target, feed_bps, status, updated_at, origin) VALUES (?, 'Hưởng thụ', ?, '2026-11-30', ?, ?, ?, ?, ?)",
      )
      .run(
        crypto.randomUUID(),
        r.kind,
        r.target,
        r.feed_bps,
        r.status,
        NOW,
        r.origin,
      );
  };
  const insertEntry = (kind: string, amount: unknown) =>
    sqlite
      .prepare(
        "INSERT INTO jar_entries (id, jar_id, kind, amount, occurred_at, updated_at, origin) VALUES (?, ?, ?, ?, '2026-11-30T09:00:00+07:00', ?, 'web')",
      )
      .run(crypto.randomUUID(), crypto.randomUUID(), kind, amount, NOW);
  const insertRule = (autoApply: unknown) =>
    sqlite
      .prepare(
        "INSERT INTO income_rules (id, name, lines, auto_apply, updated_at, origin) VALUES (?, 'Lương IT', '[]', ?, ?, 'web')",
      )
      .run(crypto.randomUUID(), autoApply, NOW);
  const insertJarCategory = (categoryId: string) =>
    sqlite
      .prepare(
        "INSERT INTO jar_categories (id, category_id, jar_id, updated_at, origin) VALUES (?, ?, ?, ?, 'web')",
      )
      .run(crypto.randomUUID(), categoryId, crypto.randomUUID(), NOW);
  const insertOverride = (transactionId: string, origin = "web") =>
    sqlite
      .prepare(
        "INSERT INTO jar_overrides (id, transaction_id, jar_id, updated_at, origin) VALUES (?, ?, ?, ?, ?)",
      )
      .run(
        crypto.randomUUID(),
        transactionId,
        crypto.randomUUID(),
        NOW,
        origin,
      );

  it("jars: defaults, enums, target > 0 and feed_bps 0..10000", () => {
    insertJar();
    expect(
      sqlite
        .prepare(
          "SELECT status, sort_order, parent_id, target, deadline, feed_bps FROM jars",
        )
        .get(),
    ).toEqual({
      status: "active",
      sort_order: 0,
      parent_id: null,
      target: null,
      deadline: null,
      feed_bps: null,
    });
    for (const kind of ["spend", "saving", "goal"])
      expect(() => insertJar({ kind })).not.toThrow();
    expect(() => insertJar({ kind: "budget" })).toThrow(CHECK);
    for (const status of ["reached", "closed"])
      expect(() => insertJar({ status })).not.toThrow();
    expect(() => insertJar({ status: "paused" })).toThrow(CHECK);
    expect(() =>
      insertJar({ kind: "goal", target: 8_000_000, feed_bps: 3_000 }),
    ).not.toThrow();
    for (const target of [0, -1, 1.5, "8tr"])
      expect(() => insertJar({ target })).toThrow(CHECK);
    for (const feed_bps of [0, 10_000])
      expect(() => insertJar({ feed_bps })).not.toThrow();
    for (const feed_bps of [-1, 10_001, 12.5])
      expect(() => insertJar({ feed_bps })).toThrow(CHECK);
    expect(() => insertJar({ origin: "ios" })).toThrow(CHECK);
  });

  it("jar_entries: kind enum, signed non-zero integer amount", () => {
    for (const k of ["allocate", "seed", "transfer", "release"])
      expect(() => insertEntry(k, 1_000)).not.toThrow();
    expect(() => insertEntry("transfer", -1_000)).not.toThrow();
    expect(() => insertEntry("spend", 1_000)).toThrow(CHECK);
    for (const a of [0, 2.5, "abc"])
      expect(() => insertEntry("seed", a)).toThrow(CHECK);
  });

  it("income_rules: defaults, auto_apply only 0/1", () => {
    insertRule(0);
    expect(
      sqlite
        .prepare(
          "SELECT category_ids, auto_apply, sort_order FROM income_rules",
        )
        .get(),
    ).toEqual({ category_ids: "[]", auto_apply: 0, sort_order: 0 });
    expect(() => insertRule(1)).not.toThrow();
    for (const v of [2, -1, 0.5, "yes"])
      expect(() => insertRule(v)).toThrow(CHECK);
  });

  it("jar_categories / jar_overrides: one row per category / transaction", () => {
    const c = crypto.randomUUID();
    insertJarCategory(c);
    expect(() => insertJarCategory(c)).toThrow(/UNIQUE constraint failed/);
    expect(() => insertJarCategory(crypto.randomUUID())).not.toThrow();
    const t = crypto.randomUUID();
    insertOverride(t);
    expect(() => insertOverride(t)).toThrow(/UNIQUE constraint failed/);
    expect(() => insertOverride(crypto.randomUUID(), "ios")).toThrow(CHECK);
  });

  it("is applied on top of a 0002 database without touching its tables, and re-running is a no-op", () => {
    const dir = mkdtempSync(join(tmpdir(), "jars-mig-"));
    mkdirSync(join(dir, "meta"));
    const journal = JSON.parse(
      readFileSync(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    ) as { entries: { tag: string }[] };
    const upTo0002 = journal.entries.slice(0, 3);
    expect(upTo0002.at(-1)?.tag).toBe("0002_budgets_loans");
    for (const e of upTo0002)
      copyFileSync(
        join(migrationsFolder, `${e.tag}.sql`),
        join(dir, `${e.tag}.sql`),
      );
    writeFileSync(
      join(dir, "meta/_journal.json"),
      JSON.stringify({ ...journal, entries: upTo0002 }),
    );
    const old = new Database(":memory:");
    old.pragma("foreign_keys = ON");
    const oldDb = drizzle(old);
    migrate(oldDb, { migrationsFolder: dir });
    const schemaOf = (names: string[]) =>
      old
        .prepare(
          `SELECT name, sql FROM sqlite_master WHERE tbl_name IN (${names.map(() => "?").join(", ")}) ORDER BY name`,
        )
        .all(...names);
    const untouched = [
      "categories",
      "transactions",
      "balance_checkpoints",
      "budgets",
      "budget_amounts",
      "loans",
      "loan_entries",
    ];
    const before = schemaOf(untouched);
    old
      .prepare(
        "INSERT INTO categories (id, name, type, updated_at, origin) VALUES ('c1', 'Cafe', 'expense', ?, 'web')",
      )
      .run(NOW);
    expect(() => old.prepare("SELECT count(*) FROM jars").get()).toThrow(
      /no such table/,
    );

    migrate(oldDb, { migrationsFolder });
    migrate(oldDb, { migrationsFolder });
    for (const t of [
      "jars",
      "jar_categories",
      "jar_entries",
      "income_rules",
      "jar_overrides",
    ])
      expect(old.prepare(`SELECT count(*) FROM ${t}`).pluck().get()).toBe(0);
    expect(schemaOf(untouched)).toEqual(before);
    expect(old.prepare("SELECT name FROM categories").pluck().all()).toEqual([
      "Cafe",
    ]);
    expect(
      old.prepare("SELECT count(*) FROM __drizzle_migrations").pluck().get(),
    ).toBe(journal.entries.length);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("investments / investment_entries / asset_prices (migration 0004)", () => {
  const CHECK = /CHECK constraint failed/;
  const insertInvestment = (over: Record<string, unknown> = {}) => {
    const r = {
      asset: "gold",
      product: "ring",
      provider: "phuquy",
      origin: "web",
      ...over,
    };
    return sqlite
      .prepare(
        "INSERT INTO investments (id, asset, product, provider, name, updated_at, origin) VALUES (?, ?, ?, ?, 'Nhẫn tròn · Phú Quý', ?, ?)",
      )
      .run(crypto.randomUUID(), r.asset, r.product, r.provider, NOW, r.origin);
  };
  const insertEntry = (kind: unknown, qty: unknown, amount: unknown) =>
    sqlite
      .prepare(
        "INSERT INTO investment_entries (id, investment_id, kind, qty_milli, amount, occurred_at, updated_at, origin) VALUES (?, ?, ?, ?, ?, '2026-12-01T09:00:00+07:00', ?, 'web')",
      )
      .run(crypto.randomUUID(), crypto.randomUUID(), kind, qty, amount, NOW);
  const insertPrice = (over: Record<string, unknown> = {}) => {
    const r = {
      provider: "phuquy",
      product: "ring",
      buy: 15_000_000,
      sell: 15_300_000,
      ...over,
    };
    return sqlite
      .prepare(
        "INSERT INTO asset_prices (id, provider, product, date, buy, sell, fetched_at, updated_at, origin) VALUES (?, ?, ?, '2026-12-01', ?, ?, ?, ?, 'web')",
      )
      .run(crypto.randomUUID(), r.provider, r.product, r.buy, r.sell, NOW, NOW);
  };

  it("investments: defaults and enums", () => {
    insertInvestment();
    expect(
      sqlite
        .prepare("SELECT sort_order, note, deleted_at FROM investments")
        .get(),
    ).toEqual({ sort_order: 0, note: null, deleted_at: null });
    for (const product of ["ring", "sjc"])
      expect(() => insertInvestment({ product })).not.toThrow();
    for (const provider of ["phuquy", "pnj", "btmc"])
      expect(() => insertInvestment({ provider })).not.toThrow();
    expect(() => insertInvestment({ asset: "stock" })).toThrow(CHECK);
    expect(() => insertInvestment({ product: "bar" })).toThrow(CHECK);
    expect(() => insertInvestment({ provider: "doji" })).toThrow(CHECK);
    expect(() => insertInvestment({ origin: "ios" })).toThrow(CHECK);
  });

  it("investment_entries: buy/sell, integer qty_milli > 0 and amount > 0", () => {
    expect(() => insertEntry("buy", 2_000, 16_600_000)).not.toThrow();
    expect(() => insertEntry("sell", 500, 4_000_000)).not.toThrow();
    expect(() => insertEntry("transfer", 1_000, 1)).toThrow(CHECK);
    for (const q of [0, -1, 1.5, "abc"])
      expect(() => insertEntry("buy", q, 1_000)).toThrow(CHECK);
    for (const a of [0, -5, 2.5, "abc"])
      expect(() => insertEntry("buy", 1_000, a)).toThrow(CHECK);
  });

  it("asset_prices: enums and integer prices > 0", () => {
    expect(() => insertPrice()).not.toThrow();
    expect(() => insertPrice({ provider: "sjc" })).toThrow(CHECK);
    expect(() => insertPrice({ product: "coin" })).toThrow(CHECK);
    for (const v of [0, -1, 1.5])
      expect(() => insertPrice({ buy: v })).toThrow(CHECK);
    for (const v of [0, -1, 1.5])
      expect(() => insertPrice({ sell: v })).toThrow(CHECK);
  });

  it("is applied on top of a 0003 database without touching its tables, and re-running is a no-op", () => {
    const dir = mkdtempSync(join(tmpdir(), "jars-mig-"));
    mkdirSync(join(dir, "meta"));
    const journal = JSON.parse(
      readFileSync(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    ) as { entries: { tag: string }[] };
    const upTo0003 = journal.entries.slice(0, 4);
    expect(upTo0003.at(-1)?.tag).toBe("0003_jars");
    for (const e of upTo0003)
      copyFileSync(
        join(migrationsFolder, `${e.tag}.sql`),
        join(dir, `${e.tag}.sql`),
      );
    writeFileSync(
      join(dir, "meta/_journal.json"),
      JSON.stringify({ ...journal, entries: upTo0003 }),
    );
    const old = new Database(":memory:");
    old.pragma("foreign_keys = ON");
    const oldDb = drizzle(old);
    migrate(oldDb, { migrationsFolder: dir });
    const untouched = [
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
    ];
    const schemaOf = (): { name: string; sql: string }[] =>
      old
        .prepare(
          `SELECT name, sql FROM sqlite_master WHERE tbl_name IN (${untouched.map(() => "?").join(", ")}) ORDER BY name`,
        )
        .all(...untouched) as { name: string; sql: string }[];
    const before = schemaOf();
    old
      .prepare(
        "INSERT INTO jars (id, name, kind, start_date, updated_at, origin) VALUES ('j1', 'Tăng trưởng', 'saving', '2026-11-30', ?, 'web')",
      )
      .run(NOW);
    expect(() => old.prepare("SELECT count(*) FROM investments").get()).toThrow(
      /no such table/,
    );

    migrate(oldDb, { migrationsFolder });
    migrate(oldDb, { migrationsFolder });
    for (const t of ["investments", "investment_entries", "asset_prices"])
      expect(old.prepare(`SELECT count(*) FROM ${t}`).pluck().get()).toBe(0);
    expect(schemaOf().filter((row) => row.name !== "jars")).toEqual(
      before.filter((row) => row.name !== "jars"),
    );
    expect(
      old
        .prepare("SELECT feed_monthly FROM jars WHERE id = 'j1'")
        .pluck()
        .get(),
    ).toBeNull();
    expect(old.prepare("SELECT name FROM jars").pluck().all()).toEqual([
      "Tăng trưởng",
    ]);
    expect(
      old.prepare("SELECT count(*) FROM __drizzle_migrations").pluck().get(),
    ).toBe(journal.entries.length);
    rmSync(dir, { recursive: true, force: true });
  });
});
