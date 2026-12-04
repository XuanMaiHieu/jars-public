/**
 * The five jar tabs end to end (ADR 20, J-02): two devices (real
 * migrations, real runner) through one in-memory fake Sheet. Also: the
 * `budgets` / `budget_amounts` tabs are no longer read or written
 * (PRD-04 v2 §11 Q1).
 *
 * The jar services (J-13) are not used here: records are written straight
 * into SQLite the way a service does (`updated_at` from the device clock,
 * `origin` = device, deterministic ids from `domain/ids.ts`, soft delete).
 */
import {
  budgetAmounts,
  budgets,
  incomeRules,
  jarCategories,
  jarEntries,
  jarOverrides,
  jars,
} from "@jars/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  jarAllocationEntryId,
  jarCategoryId,
  jarOverrideId,
} from "../domain/ids";
import { createFakeSheets } from "../sheets/fake-sheets";
import {
  CATEGORIES_TAB,
  CHECKPOINTS_TAB,
  INCOME_RULES_TAB,
  JAR_CATEGORIES_TAB,
  JAR_OVERRIDES_TAB,
  JARS_TAB,
  LOAN_ENTRIES_TAB,
  LOANS_TAB,
  SYNC_LOG_TAB,
  TAB_INCOME_RULES,
  TAB_JAR_CATEGORIES,
  TAB_JAR_ENTRIES,
  TAB_JAR_OVERRIDES,
  TAB_JARS,
  TRANSACTIONS_TAB,
} from "../sheets/specs";
import type {
  IncomeRuleRecord,
  JarCategoryRecord,
  JarEntryRecord,
  JarRecord,
} from "./jar-codecs";
import { incomeRuleRecordFromRow, incomeRuleRecordToRow } from "./local-store";
import {
  cat,
  type Dev,
  dump,
  expectConverged,
  lwwSheetRecords,
  makeClock,
  makeDev,
  nextId,
  quiet,
  txn,
} from "./test-support/harness";

// ---------------------------------------------------------------------------
// direct writes (what the J-13 services will do)

function putJar(d: Dev, over: Partial<JarRecord> = {}): JarRecord {
  const r: JarRecord = {
    id: nextId(),
    name: "Thiết yếu",
    icon: null,
    color: null,
    kind: "spend",
    parentId: null,
    startDate: "2026-12-01",
    target: null,
    deadline: null,
    feedBps: null,
    feedMonthly: null,
    status: "active",
    sortOrder: 0,
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
    ...over,
  };
  d.db.insert(jars).values(r).run();
  return r;
}

function editJar(d: Dev, id: string, patch: Partial<JarRecord>): void {
  d.db
    .update(jars)
    .set({ ...patch, updatedAt: d.clock.now(), origin: d.name })
    .where(eq(jars.id, id))
    .run();
}

/** `setCategoryJar`: upsert by the deterministic id. */
function assignCategory(
  d: Dev,
  categoryId: string,
  jarId: string,
): JarCategoryRecord {
  const r: JarCategoryRecord = {
    id: jarCategoryId(categoryId),
    categoryId,
    jarId,
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
  };
  d.db
    .insert(jarCategories)
    .values(r)
    .onConflictDoUpdate({
      target: jarCategories.id,
      set: { jarId, updatedAt: r.updatedAt, origin: r.origin, deletedAt: null },
    })
    .run();
  return r;
}

/** `applyAllocation`: one `allocate` row per jar, deterministic ids. */
function allocate(
  d: Dev,
  incomeTxId: string,
  lines: readonly { jarId: string; amount: number }[],
): JarEntryRecord[] {
  return lines.map(({ jarId, amount }) => {
    const r: JarEntryRecord = {
      id: jarAllocationEntryId(incomeTxId, jarId),
      jarId,
      kind: "allocate",
      amount,
      occurredAt: "2026-12-05T09:00:00+07:00",
      sourceTxId: incomeTxId,
      transferGroup: null,
      note: null,
      updatedAt: d.clock.now(),
      deletedAt: null,
      origin: d.name,
    };
    d.db
      .insert(jarEntries)
      .values(r)
      .onConflictDoUpdate({
        target: jarEntries.id,
        set: {
          amount,
          updatedAt: r.updatedAt,
          origin: r.origin,
          deletedAt: null,
        },
      })
      .run();
    return r;
  });
}

function putRule(
  d: Dev,
  over: Partial<IncomeRuleRecord> & Pick<IncomeRuleRecord, "lines">,
): IncomeRuleRecord {
  const r: IncomeRuleRecord = {
    id: nextId(),
    name: "Lương IT",
    categoryIds: [],
    autoApply: false,
    sortOrder: 0,
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
    ...over,
  };
  d.db.insert(incomeRules).values(incomeRuleRecordToRow(r)).run();
  return r;
}

function overrideTx(d: Dev, transactionId: string, jarId: string): void {
  const at = d.clock.now();
  d.db
    .insert(jarOverrides)
    .values({
      id: jarOverrideId(transactionId),
      transactionId,
      jarId,
      updatedAt: at,
      deletedAt: null,
      origin: d.name,
    })
    .onConflictDoUpdate({
      target: jarOverrides.id,
      set: { jarId, updatedAt: at, origin: d.name, deletedAt: null },
    })
    .run();
}

function softDeleteJar(d: Dev, id: string): void {
  const at = d.clock.now();
  d.db
    .update(jars)
    .set({ deletedAt: at, updatedAt: at, origin: d.name })
    .where(eq(jars.id, id))
    .run();
}

async function runAll(...devs: Dev[]): Promise<void> {
  for (const d of devs) {
    const r = await d.runner.run();
    expect(r.ok, `${d.name}: ${r.error ?? ""}`).toBe(true);
  }
}

/** The old ADR 18 `budgets` header (the tab is no longer managed). */
const LEGACY_BUDGETS_HEADER = [
  "Tên",
  "Chu kỳ",
  "Phạm vi",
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
];

// ---------------------------------------------------------------------------

describe("jar tabs over the fake sheet (real runner)", () => {
  it("created on web, pulled by Android; display + machine columns; then quiet", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const food = cat(web, "Ăn uống");
    const salary = cat(web, "Lương", "income");
    const ess = putJar(web, { name: "Thiết yếu", icon: "home" });
    const fun = putJar(web, { name: "Hưởng thụ", sortOrder: 1 });
    const goal = putJar(web, {
      name: "Đồng hồ mới",
      kind: "goal",
      parentId: fun.id,
      target: 8_000_000,
      deadline: "2027-06-01",
      feedBps: 2500,
      feedMonthly: null,
    });
    const jc = assignCategory(web, food.id, ess.id);
    const income = txn(web, salary.id, 13_080_000);
    const [a1, a2] = allocate(web, income.id, [
      { jarId: ess.id, amount: 8_080_000 },
      { jarId: fun.id, amount: 5_000_000 },
    ]);
    const rule = putRule(web, {
      categoryIds: [salary.id],
      lines: [
        { jarId: ess.id, kind: "fixed", value: 4_500_000 },
        { jarId: fun.id, kind: "percent", value: 1000 },
        { jarId: goal.id, kind: "remainder" },
      ],
    });
    const spent = txn(web, food.id, 250_000);
    overrideTx(web, spent.id, goal.id);

    const r = await web.runner.run();
    // 2 categories + 2 transactions + 3 jars + 1 + 2 + 1 + 1
    expect(r).toMatchObject({ ok: true, pushed: 12, conflicts: 0 });
    expect(sheets.rows(TAB_JARS)).toEqual([
      [...JARS_TAB.header],
      [
        "Thiết yếu",
        "Chi tiêu",
        "",
        ess.id,
        "Thiết yếu",
        "home",
        "",
        "spend",
        "",
        "2026-12-01",
        "",
        "",
        "",
        "active",
        0,
        ess.updatedAt,
        "",
        "web",
      ],
      expect.arrayContaining(["Hưởng thụ"]),
      [
        "Đồng hồ mới",
        "Mục tiêu",
        "Hưởng thụ",
        goal.id,
        "Đồng hồ mới",
        "",
        "",
        "goal",
        fun.id,
        "2026-12-01",
        8_000_000,
        "2027-06-01",
        2500,
        "active",
        0,
        goal.updatedAt,
        "",
        "web",
      ],
    ]);
    expect(sheets.rows(TAB_JAR_CATEGORIES)).toEqual([
      [...JAR_CATEGORIES_TAB.header],
      ["Ăn uống", "Thiết yếu", jc.id, food.id, ess.id, jc.updatedAt, "", "web"],
    ]);
    expect(sheets.rows(TAB_JAR_ENTRIES).map((row) => row.slice(0, 4))).toEqual([
      ["Hũ", "Loại", "Số tiền", "id"],
      ["Thiết yếu", "Chia thu nhập", 8_080_000, a1?.id],
      ["Hưởng thụ", "Chia thu nhập", 5_000_000, a2?.id],
    ]);
    const ruleRow = sheets.rows(TAB_INCOME_RULES)[1];
    expect(ruleRow?.slice(0, 4)).toEqual([
      "Lương IT",
      "Lương",
      rule.id,
      "Lương IT",
    ]);
    expect(ruleRow?.[4]).toBe(JSON.stringify([salary.id]));
    expect(JSON.parse(String(ruleRow?.[5]))).toEqual([
      { jar_id: ess.id, kind: "fixed", value: 4_500_000 },
      { jar_id: fun.id, kind: "percent", value: 1000 },
      { jar_id: goal.id, kind: "remainder" },
    ]);
    expect(sheets.rows(TAB_JAR_OVERRIDES)[1]?.slice(0, 3)).toEqual([
      "Đồng hồ mới",
      jarOverrideId(spent.id),
      spent.id,
    ]);

    const android = makeDev("android", sheets, clock);
    expect(await android.runner.run()).toMatchObject({ ok: true, pulled: 12 });
    const w = dump(web.db);
    const an = dump(android.db);
    expect(an.jars).toEqual(w.jars);
    expect(an.jarCategories).toEqual(w.jarCategories);
    expect(an.jarEntries).toEqual(w.jarEntries);
    expect(an.incomeRules).toEqual(w.incomeRules);
    expect(an.jarOverrides).toEqual(w.jarOverrides);
    expect(an.incomeRules[0]?.lines).toEqual(rule.lines);
    expectConverged(sheets, web, android);

    for (const d of [web, android, web]) {
      sheets.resetCalls();
      expect(quiet(await d.runner.run())).toBe(true);
      expect(sheets.requestCount()).toMatchObject({ reads: 1, writes: 0 });
    }
  });

  it("jar_categories: two devices assign the same category offline → one row, later assignment wins (no UNIQUE failure)", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const food = cat(web, "Ăn uống");
    const ess = putJar(web, { name: "Thiết yếu" });
    const fun = putJar(web, { name: "Hưởng thụ" });
    await runAll(web, android);

    // both offline: same category, different jars, android later
    const wa = assignCategory(web, food.id, ess.id);
    const aa = assignCategory(android, food.id, fun.id);
    expect(wa.id).toBe(aa.id);
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    const onSheet = lwwSheetRecords(sheets).jarCategories.rows;
    expect(onSheet).toHaveLength(1);
    expect(onSheet[0]?.record).toMatchObject({
      jarId: fun.id,
      origin: "android",
    });
    for (const d of [web, android]) {
      expect(dump(d.db).jarCategories).toEqual([
        expect.objectContaining({ id: aa.id, jarId: fun.id }),
      ]);
    }

    // reassign again on web (later) → moves back, still one row
    assignCategory(web, food.id, ess.id);
    await runAll(web, android);
    expectConverged(sheets, web, android);
    expect(sheets.rows(TAB_JAR_CATEGORIES)).toHaveLength(2);
    expect(dump(android.db).jarCategories[0]?.jarId).toBe(ess.id);
  });

  it("jar_categories: both devices assign before ever syncing (both insert the same id) → converge", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const catId = nextId();
    const jarA = nextId();
    const jarB = nextId();
    assignCategory(web, catId, jarA);
    assignCategory(android, catId, jarB); // later
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    expect(lwwSheetRecords(sheets).jarCategories.rows).toHaveLength(1);
    expect(dump(web.db).jarCategories[0]?.jarId).toBe(jarB);
  });

  it("allocate entries: both devices split the same income offline → same ids, never doubled", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const salary = cat(web, "Lương", "income");
    const ess = putJar(web, { name: "Thiết yếu" });
    const grow = putJar(web, { name: "Tăng trưởng", kind: "saving" });
    const income = txn(web, salary.id, 10_000_000);
    await runAll(web, android);

    allocate(web, income.id, [
      { jarId: ess.id, amount: 6_000_000 },
      { jarId: grow.id, amount: 4_000_000 },
    ]);
    // android splits the same income a little later, differently
    allocate(android, income.id, [
      { jarId: ess.id, amount: 4_500_000 },
      { jarId: grow.id, amount: 5_500_000 },
    ]);
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    const rows = lwwSheetRecords(sheets).jarEntries.rows;
    expect(rows).toHaveLength(2);
    for (const d of [web, android]) {
      const entries = dump(d.db).jarEntries;
      expect(entries).toHaveLength(2);
      const total = entries.reduce((s, e) => s + e.amount, 0);
      expect(total).toBe(10_000_000); // = the income, not 2×
      expect(new Map(entries.map((e) => [e.jarId, e.amount]))).toEqual(
        new Map([
          [ess.id, 4_500_000],
          [grow.id, 5_500_000],
        ]),
      );
    }
  });

  it("delete vs edit on jars: a later delete wins; a later edit revives", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const j1 = putJar(web, { name: "Sức khỏe" });
    const j2 = putJar(web, { name: "Quà & Lễ" });
    await runAll(web, android);

    editJar(web, j1.id, { icon: "heart" });
    softDeleteJar(android, j1.id);
    softDeleteJar(web, j2.id);
    editJar(android, j2.id, { name: "Quà tặng & Lễ" });
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      const byId = new Map(dump(d.db).jars.map((x) => [x.id, x]));
      expect(byId.get(j1.id)?.deletedAt).not.toBeNull();
      expect(byId.get(j2.id)).toMatchObject({
        name: "Quà tặng & Lễ",
        deletedAt: null,
      });
    }
    expect(sheets.rows(TAB_JARS)).toHaveLength(3); // tombstone kept
  });

  it("bad rows (lines JSON, non-integer amount, bad enum, wrong deterministic id) → MALFORMED, the cycle goes on, repaired by the device that has them", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const ess = putJar(web, { name: "Thiết yếu" });
    const rule = putRule(web, {
      lines: [{ jarId: ess.id, kind: "remainder" }],
    });
    const income = nextId();
    const [entry] = allocate(web, income, [{ jarId: ess.id, amount: 900_000 }]);
    await runAll(web);

    // owner edits machine cells by hand
    sheets.editCell(TAB_INCOME_RULES, "F2", "[{jar_id: Thiết yếu}]"); // lines
    sheets.editCell(TAB_JAR_ENTRIES, "G2", 900_000.5); // amount
    sheets.editCell(TAB_JARS, "H2", "bucket"); // kind
    // a hand-typed jar_categories row whose id is not jarCategoryId(category)
    sheets.editCell(TAB_JAR_CATEGORIES, "C2", nextId());
    sheets.editCell(TAB_JAR_CATEGORIES, "D2", nextId());
    sheets.editCell(TAB_JAR_CATEGORIES, "E2", ess.id);
    sheets.editCell(TAB_JAR_CATEGORIES, "F2", clock.now());
    sheets.editCell(TAB_JAR_CATEGORIES, "H2", "web");
    const fun = putJar(android, { name: "Hưởng thụ" });

    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, conflicts: 4 });
    expect(android.runner.status().conflicts).toEqual([
      { reason: "MALFORMED_REMOTE_ROW", count: 4 },
    ]);
    expect(android.logs).toContainEqual(
      expect.objectContaining({ level: "warn", event: "conflicts" }),
    );
    // the rest went through: android's jar pushed, nothing bad pulled
    expect(dump(android.db).jars.map((j) => j.id)).toEqual([fun.id]);
    expect(dump(android.db).incomeRules).toEqual([]);
    expect(dump(android.db).jarEntries).toEqual([]);
    expect(dump(android.db).jarCategories).toEqual([]);
    expect(lwwSheetRecords(sheets).jars.rows.map((x) => x.record.id)).toEqual([
      fun.id,
    ]);

    // web has the rule, the entry and the jar → repairs those three rows
    await runAll(web);
    expect(web.lastPlan?.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: "income_rules",
          id: rule.id,
          repaired: true,
        }),
        expect.objectContaining({
          table: "jar_entries",
          id: entry?.id,
          repaired: true,
        }),
        expect.objectContaining({ table: "jars", id: ess.id, repaired: true }),
      ]),
    );
    await runAll(android);
    expect(dump(android.db).incomeRules).toEqual([rule]);
    expect(dump(android.db).jarEntries.map((e) => e.amount)).toEqual([900_000]);
    expect(
      dump(android.db)
        .jars.map((j) => j.id)
        .sort(),
    ).toEqual([ess.id, fun.id].sort());
    // the bad hand-typed category row is never pulled
    expect(dump(android.db).jarCategories).toEqual([]);
  });

  it("a jar tab with a hand-edited header halts the cycle (HEADER_MISMATCH), nothing is written", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    putJar(web);
    await runAll(web);
    sheets.editCell(TAB_JAR_OVERRIDES, "A1", "Tên hũ");
    putJar(web, { name: "Hưởng thụ" });
    sheets.resetCalls();
    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: false, errorCode: "SYNC_HEADER_MISMATCH" });
    expect(r.error).toContain("jar_overrides");
    expect(sheets.requestCount().writes).toBe(0);
    expect(sheets.rows(TAB_JARS)).toHaveLength(2);
    // fixed by hand → the next forced run goes through
    sheets.editCell(TAB_JAR_OVERRIDES, "A1", JAR_OVERRIDES_TAB.header[0] ?? "");
    expect((await web.runner.run({ force: true })).ok).toBe(true);
    expect(sheets.rows(TAB_JARS)).toHaveLength(3);
    expectConverged(sheets, web);
  });

  it("jar names in display cells may be stale until their row is written again", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const food = cat(web, "Ăn uống");
    const ess = putJar(web, { name: "Thiết yếu" });
    assignCategory(web, food.id, ess.id);
    await runAll(web);
    editJar(web, ess.id, { name: "Chi tiêu thiết yếu" });
    sheets.resetCalls();
    expect(await web.runner.run()).toMatchObject({ ok: true, pushed: 1 });
    expect(sheets.rows(TAB_JARS)[1]?.[0]).toBe("Chi tiêu thiết yếu");
    expect(sheets.rows(TAB_JAR_CATEGORIES)[1]?.[1]).toBe("Thiết yếu"); // stale
    assignCategory(web, food.id, ess.id); // rewrites its own row
    await runAll(web);
    expect(sheets.rows(TAB_JAR_CATEGORIES)[1]?.[1]).toBe("Chi tiêu thiết yếu");
  });

  it("interleaved writes on every table converge; 1 read and ≤ 12 writes per cycle", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const food = cat(web, "Ăn uống");
    const salary = cat(web, "Lương", "income");
    await runAll(web, android);
    const ess = putJar(web, { name: "Thiết yếu" });
    assignCategory(android, food.id, nextId());
    const income = txn(android, salary.id, 5_000_000);
    allocate(android, income.id, [{ jarId: ess.id, amount: 5_000_000 }]);
    putRule(web, {
      categoryIds: [salary.id],
      lines: [{ jarId: ess.id, kind: "remainder" }],
    });
    overrideTx(web, nextId(), ess.id);
    web.svc.checkpoints.create({ at: "2026-11-01T00:00:00+07:00", amount: 9 });
    for (const d of [web, android, web, android]) {
      sheets.resetCalls();
      expect((await d.runner.run()).ok).toBe(true);
      const n = sheets.requestCount();
      expect(n.reads).toBe(1);
      expect(n.writes).toBeLessThanOrEqual(12);
    }
    expectConverged(sheets, web, android);
  });
});

describe("budgets / budget_amounts are no longer synced (PRD-04 v2 §11 Q1)", () => {
  it("existing tabs are left untouched (never read, never written); local rows stay local", async () => {
    const legacyRow = [
      "Ăn uống",
      "Tháng",
      "Tất cả",
      nextId(),
      "Ăn uống",
      "",
      "",
      "month",
      "all",
      "[]",
      "2026-11-01",
      "",
      "none",
      80,
      0,
      "2026-11-18T05:00:00.000Z",
      "",
      "web",
    ];
    const sheets = createFakeSheets({
      tabs: {
        transactions: [[...TRANSACTIONS_TAB.header]],
        categories: [[...CATEGORIES_TAB.header]],
        sync_log: [[...SYNC_LOG_TAB.header]],
        balance_checkpoints: [[...CHECKPOINTS_TAB.header]],
        budgets: [LEGACY_BUDGETS_HEADER, legacyRow],
        // even a broken header there no longer halts anything
        budget_amounts: [["sửa tay"], ["rác", 1]],
        loans: [[...LOANS_TAB.header]],
        loan_entries: [[...LOAN_ENTRIES_TAB.header]],
      },
    });
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const at = clock.now();
    const localBudget = nextId();
    web.db
      .insert(budgets)
      .values({
        id: localBudget,
        name: "Đi lại",
        icon: null,
        color: null,
        period: "month",
        scope: "all",
        categoryIds: "[]",
        startDate: "2026-11-01",
        endDate: null,
        rollover: "none",
        alertPct: 80,
        sortOrder: 0,
        updatedAt: at,
        deletedAt: null,
        origin: "web",
      })
      .run();
    web.db
      .insert(budgetAmounts)
      .values({
        id: nextId(),
        budgetId: localBudget,
        effectiveFrom: "2026-11-01",
        amount: 1_000_000,
        updatedAt: at,
        deletedAt: null,
        origin: "web",
      })
      .run();
    putJar(web);

    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: true, pushed: 1, pulled: 0, conflicts: 0 });
    // the 5 jar tabs were added after the existing ones
    expect(sheets.tabTitles()).toEqual([
      "transactions",
      "categories",
      "sync_log",
      "balance_checkpoints",
      "budgets",
      "budget_amounts",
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
    expect(sheets.rows("budgets")).toEqual([LEGACY_BUDGETS_HEADER, legacyRow]);
    expect(sheets.rows("budget_amounts")).toEqual([["sửa tay"], ["rác", 1]]);
    // no request ever names those tabs
    for (const c of sheets.calls) {
      for (const range of c.ranges) expect(range).not.toMatch(/^'?budget/);
    }
    // the sheet's budget row was not pulled; the local ones were kept
    expect(
      web.db
        .select({ id: budgets.id })
        .from(budgets)
        .all()
        .map((b) => b.id),
    ).toEqual([localBudget]);
    expect(web.db.select().from(budgetAmounts).all()).toHaveLength(1);

    // a new device sees no budgets at all
    const android = makeDev("android", sheets, clock);
    await runAll(android, web, android);
    expect(android.db.select().from(budgets).all()).toEqual([]);
    expect(android.db.select().from(budgetAmounts).all()).toEqual([]);
    expectConverged(sheets, web, android);
  });

  it("a brand new sheet does not get the budgets tabs", async () => {
    const sheets = createFakeSheets();
    const web = makeDev("web", sheets, makeClock());
    await runAll(web);
    expect(sheets.tabTitles()).not.toContain("budgets");
    expect(sheets.tabTitles()).not.toContain("budget_amounts");
    expect(sheets.rows(TAB_INCOME_RULES)).toEqual([
      [...INCOME_RULES_TAB.header],
    ]);
  });
});

describe("income_rules local row ↔ record", () => {
  it("round trip; a corrupt local JSON cell is reported, never guessed", () => {
    const r: IncomeRuleRecord = {
      id: nextId(),
      name: "Thưởng",
      categoryIds: [nextId()],
      lines: [
        { jarId: nextId(), kind: "percent", value: 3000 },
        { jarId: nextId(), kind: "remainder" },
      ],
      autoApply: true,
      sortOrder: 2,
      updatedAt: "2026-11-30T00:00:00.000Z",
      deletedAt: null,
      origin: "web",
    };
    const row = incomeRuleRecordToRow(r);
    expect(row.autoApply).toBe(1);
    expect(incomeRuleRecordFromRow(row)).toEqual({ ok: true, record: r });
    expect(incomeRuleRecordFromRow({ ...row, lines: "{oops" })).toEqual({
      ok: false,
      error: expect.stringContaining("lines"),
    });
    expect(incomeRuleRecordFromRow({ ...row, lines: "[]" }).ok).toBe(false);
    expect(
      incomeRuleRecordFromRow({ ...row, categoryIds: '["x"]' }),
    ).toMatchObject({ ok: false, error: expect.stringContaining("category") });
  });

  it("a local rule with corrupt lines is left out: not pushed over the sheet copy, reported, the cycle goes on", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const ess = putJar(web);
    const rule = putRule(web, {
      lines: [{ jarId: ess.id, kind: "remainder" }],
    });
    await runAll(web, android);
    const before = sheets.rows(TAB_INCOME_RULES);

    // android's copy gets corrupted (newer updated_at, bad JSON)
    android.db
      .update(incomeRules)
      .set({ lines: "[{oops", updatedAt: clock.now() })
      .where(eq(incomeRules.id, rule.id))
      .run();
    const fun = putJar(android, { name: "Hưởng thụ" });
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, pushed: 1 });
    expect(sheets.rows(TAB_INCOME_RULES)).toEqual(before);
    expect(android.logs).toContainEqual(
      expect.objectContaining({
        level: "warn",
        event: "invalid_local_rows",
        details: [
          expect.objectContaining({ table: "income_rules", id: rule.id }),
        ],
      }),
    );
    expect(
      lwwSheetRecords(sheets)
        .jars.rows.map((x) => x.record.id)
        .sort(),
    ).toEqual([ess.id, fun.id].sort());
    // web keeps the good rule
    await runAll(web);
    expect(dump(web.db).incomeRules).toEqual([rule]);
  });
});

describe("UNIQUE guard: a local row with a non-deterministic id for the same category / transaction", () => {
  it("is re-keyed to the pulled deterministic id (newer content kept), the apply never fails", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const catId = nextId();
    const txId = nextId();
    const jarA = nextId();
    const jarB = nextId();
    // android: legacy rows with random ids (older)
    const legacyCat = nextId();
    const legacyOvr = nextId();
    const old = clock.now();
    android.db
      .insert(jarCategories)
      .values({
        id: legacyCat,
        categoryId: catId,
        jarId: jarB,
        updatedAt: old,
        deletedAt: null,
        origin: "android",
      })
      .run();
    android.db
      .insert(jarOverrides)
      .values({
        id: legacyOvr,
        transactionId: txId,
        jarId: jarB,
        updatedAt: old,
        deletedAt: null,
        origin: "android",
      })
      .run();
    // web: deterministic rows (newer)
    assignCategory(web, catId, jarA);
    overrideTx(web, txId, jarA);
    await runAll(web);

    const r = await android.runner.run();
    expect(r.ok, r.error ?? "").toBe(true);
    expect(dump(android.db).jarCategories).toEqual([
      expect.objectContaining({ id: jarCategoryId(catId), jarId: jarA }),
    ]);
    expect(dump(android.db).jarOverrides).toEqual([
      expect.objectContaining({ id: jarOverrideId(txId), jarId: jarA }),
    ]);
    // (the legacy rows were pushed too and are MALFORMED on the sheet: their
    // id is not the deterministic one; they are never pulled)
    await runAll(web, android);
    expect(dump(web.db).jarCategories).toEqual(dump(android.db).jarCategories);
  });

  it("keeps the local content when the legacy row is newer (LWW), under the deterministic id", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const catId = nextId();
    const jarA = nextId();
    const jarB = nextId();
    assignCategory(web, catId, jarA);
    await runAll(web);
    const legacy = nextId();
    android.db
      .insert(jarCategories)
      .values({
        id: legacy,
        categoryId: catId,
        jarId: jarB,
        updatedAt: clock.now(), // newer
        deletedAt: null,
        origin: "android",
      })
      .run();
    // only the pull side matters here: hide the legacy row from the push by
    // running a cycle and checking the local result
    expect((await android.runner.run()).ok).toBe(true);
    expect(dump(android.db).jarCategories).toEqual([
      expect.objectContaining({
        id: jarCategoryId(catId),
        jarId: jarB,
        origin: "android",
      }),
    ]);
    // next cycle: the local (newer) content goes up under the good id
    await runAll(android, web);
    expect(dump(web.db).jarCategories).toEqual([
      expect.objectContaining({ id: jarCategoryId(catId), jarId: jarB }),
    ]);
  });
});

describe("duplicate category merge carries the jar tables (reconcile step 5b)", () => {
  it("web 'Cafe' (A) in Thiết yếu, Android offline 'Cafe' (B < A) → B is in Thiết yếu, A's row soft-deleted", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const b = cat(android, "Cafe"); // created first → smaller id
    const a = cat(web, "Cafe");
    expect(b.id < a.id).toBe(true);
    const ess = putJar(web, { name: "Thiết yếu" });
    assignCategory(web, a.id, ess.id);
    await runAll(web, android, web, android);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      const s = dump(d.db);
      expect(s.cats.find((c) => c.id === a.id)?.deletedAt).not.toBeNull();
      const byId = new Map(s.jarCategories.map((x) => [x.id, x]));
      expect(byId.get(jarCategoryId(b.id))).toMatchObject({
        categoryId: b.id,
        jarId: ess.id,
        deletedAt: null,
      });
      expect(byId.get(jarCategoryId(a.id))?.deletedAt).not.toBeNull();
    }
    // idempotent afterwards
    for (const d of [web, android]) {
      expect(quiet(await d.runner.run())).toBe(true);
    }
  });

  it("the winner's own assignment is kept; the loser's row is soft-deleted", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const ess = putJar(web, { name: "Thiết yếu" });
    const fun = putJar(web, { name: "Hưởng thụ" });
    await runAll(web, android);
    const b = cat(android, "Cafe");
    assignCategory(android, b.id, fun.id);
    const a = cat(web, "Cafe");
    assignCategory(web, a.id, ess.id);
    await runAll(web, android, web, android);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      const live = dump(d.db).jarCategories.filter((x) => x.deletedAt === null);
      expect(live).toEqual([
        expect.objectContaining({ categoryId: b.id, jarId: fun.id }),
      ]);
    }
  });

  it("income_rules.category_ids: the loser id is replaced by the winner, deduped and sorted", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const b = cat(android, "Lương", "income"); // smaller id
    const a = cat(web, "Lương", "income");
    const bonus = cat(web, "Thưởng", "income");
    const grow = putJar(web, { name: "Tăng trưởng", kind: "saving" });
    const r1 = putRule(web, {
      categoryIds: [a.id, bonus.id].sort(),
      lines: [{ jarId: grow.id, kind: "remainder" }],
    });
    await runAll(web, android, web, android);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      expect(dump(d.db).incomeRules).toEqual([
        expect.objectContaining({
          id: r1.id,
          categoryIds: [b.id, bonus.id].sort(),
        }),
      ]);
    }
    // the rule naming both (after another merge) keeps one copy
    const rule2 = putRule(android, {
      name: "Hai",
      categoryIds: [a.id, b.id].sort(),
      lines: [{ jarId: grow.id, kind: "remainder" }],
    });
    await runAll(android, web);
    expect(
      dump(web.db).incomeRules.find((x) => x.id === rule2.id)?.categoryIds,
    ).toEqual([b.id]);
  });
});
