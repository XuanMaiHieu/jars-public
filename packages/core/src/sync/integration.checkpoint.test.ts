/**
 * `balance_checkpoints` end to end (ADR 17): two devices (real migrations,
 * services, runner) through one in-memory fake Sheet.
 */
import { balanceCheckpoints, categories, transactions } from "@jars/db";
import { describe, expect, it } from "vitest";
import {
  LEGACY_THANG_CU_CATEGORY_ID,
  migratedCheckpointId,
  migrateLegacyThangCu,
} from "../legacy-migration";
import { createFakeSheets } from "../sheets/fake-sheets";
import {
  CATEGORIES_TAB,
  CHECKPOINTS_TAB,
  SYNC_LOG_TAB,
  TAB_CHECKPOINTS,
  TRANSACTIONS_TAB,
} from "../sheets/specs";
import {
  cat,
  dump,
  expectConverged,
  makeClock,
  makeDev,
  quiet,
  txn,
} from "./test-support/harness";

const NOV1 = "2026-11-01T00:00:00+07:00";

describe("checkpoints over the fake sheet (real runner)", () => {
  it("created on web, pulled by Android; the 4th tab gets display + machine columns", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const c = web.svc.checkpoints.create({
      at: NOV1,
      amount: 134_137_924,
      note: "đếm lại",
    });
    expect(await web.runner.run()).toMatchObject({ ok: true, pushed: 1 });
    expect(sheets.rows(TAB_CHECKPOINTS)).toEqual([
      [...CHECKPOINTS_TAB.header],
      [
        "01/11/2026 00:00",
        134_137_924,
        "đếm lại",
        c.id,
        NOV1,
        134_137_924,
        c.updatedAt,
        "",
        "web",
        "đếm lại",
      ],
    ]);

    const android = makeDev("android", sheets, clock);
    expect(await android.runner.run()).toMatchObject({ ok: true, pulled: 1 });
    expect(dump(android.db).cps).toEqual([c]);
    expectConverged(sheets, web, android);
    expect(android.svc.checkpoints.balance()).toEqual(
      web.svc.checkpoints.balance(),
    );
    expect(quiet(await web.runner.run())).toBe(true);
    expect(quiet(await android.runner.run())).toBe(true);
  });

  it("case 12: both edit the same checkpoint offline → the later edit wins everywhere", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const c = web.svc.checkpoints.create({ at: NOV1, amount: 100 });
    await web.runner.run();
    await android.runner.run();

    web.svc.checkpoints.update(c.id, { amount: 111 });
    android.svc.checkpoints.update(c.id, { amount: 222, note: "sau" }); // later
    for (const d of [web, android, web, android]) {
      expect((await d.runner.run()).ok).toBe(true);
    }
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      expect(d.svc.checkpoints.get(c.id)).toMatchObject({
        amount: 222,
        note: "sau",
        origin: "android",
      });
    }
  });

  it("a soft delete propagates; both sides recompute the same balance (case 9)", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const salary = cat(web, "Lương", "income");
    txn(web, salary.id, 1_000); // 14/11 08:56
    const first = web.svc.checkpoints.create({ at: NOV1, amount: 500 });
    const second = web.svc.checkpoints.create({
      at: "2026-11-10T00:00:00+07:00",
      amount: 900,
    });
    await web.runner.run();
    await android.runner.run();
    // harness clock starts 14/11 08:00 VN, before the 08:56 transaction
    const END = "2026-11-30T00:00:00+07:00";
    expect(android.svc.checkpoints.balance(END).balance).toBe(1_900);

    android.svc.checkpoints.softDelete(second.id);
    await android.runner.run();
    await web.runner.run();
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      expect(d.svc.checkpoints.balance(END)).toEqual({
        balance: 1_500,
        checkpoint: first,
      });
      expect(d.svc.checkpoints.list().map((x) => x.id)).toEqual([first.id]);
    }
    // the tombstone stays on the sheet (soft delete only)
    expect(sheets.rows(TAB_CHECKPOINTS)).toHaveLength(3);
  });

  it("interleaved writes on all three tables converge within 2 cycles each", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const food = cat(web, "Ăn uống");
    await web.runner.run();
    await android.runner.run();
    // offline on both
    txn(web, food.id, 10_000);
    const a = web.svc.checkpoints.create({ at: NOV1, amount: 1 });
    txn(android, food.id, 20_000);
    android.svc.checkpoints.create({
      at: "2026-11-12T00:00:00+07:00",
      amount: -3,
    });
    for (const d of [web, android, web, android]) {
      sheets.resetCalls();
      expect((await d.runner.run()).ok).toBe(true);
      const n = sheets.requestCount();
      expect(n.reads).toBe(1);
      expect(n.writes).toBeLessThanOrEqual(5); // 1 update + 3 appends + log
    }
    web.svc.checkpoints.update(a.id, { amount: 2 });
    await web.runner.run();
    await android.runner.run();
    expectConverged(sheets, web, android);
    expect(dump(web.db).cps).toHaveLength(2);
    expect(web.svc.checkpoints.balance()).toEqual(
      android.svc.checkpoints.balance(),
    );
    expect(web.svc.checkpoints.balance().balance).toBe(-3);
  });

  it("legacy 'Tháng cũ' migrated on web then on a stale Android → one checkpoint, no conflict", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    web.db
      .insert(categories)
      .values({
        id: LEGACY_THANG_CU_CATEGORY_ID,
        name: "Tháng cũ",
        type: "income",
        updatedAt: clock.now(),
        origin: "import",
      })
      .run();
    const legacy = {
      id: "00000000-0000-4000-8000-000000000500",
      occurredAt: NOV1,
      categoryId: LEGACY_THANG_CU_CATEGORY_ID,
      amount: 134_137_924,
      note: null,
      updatedAt: clock.now(),
      deletedAt: null,
      origin: "web" as const,
    };
    web.db.insert(transactions).values(legacy).run();
    await web.runner.run();
    const android = makeDev("android", sheets, clock);
    await android.runner.run(); // the v1 state, live "Tháng cũ"

    // new build: server migrates first (before its first cycle), syncs
    expect(
      migrateLegacyThangCu(web.db, { origin: "web", now: clock.now }),
    ).toMatchObject({ checkpointsCreated: 1, transactionsDeleted: 1 });
    await web.runner.run();
    // Android's new build migrates its own (stale) copy before syncing
    expect(
      migrateLegacyThangCu(android.db, { origin: "android", now: clock.now }),
    ).toMatchObject({ checkpointsCreated: 1 });
    const r = await android.runner.run();
    expect(r.ok).toBe(true);
    expect(android.lastPlan?.conflicts).toEqual([]);
    expect(android.lastPlan?.checkpoints.pushUpdate).toEqual([]); // identical record
    await web.runner.run();
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      const s = dump(d.db);
      expect(s.cps.map((c) => c.id)).toEqual([migratedCheckpointId(legacy.id)]);
      expect(s.txns.every((t) => t.deletedAt !== null)).toBe(true);
      expect(s.cats.every((c) => c.deletedAt !== null)).toBe(true);
      expect(d.svc.checkpoints.balance().balance).toBe(134_137_924);
    }
    expect(
      web.db
        .select()
        .from(balanceCheckpoints)
        .all()
        .filter((c) => !c.deletedAt),
    ).toHaveLength(1);
  });

  it("a v1 spreadsheet (3 tabs, data) gains the missing tabs on the first cycle", async () => {
    const sheets = createFakeSheets({
      tabs: {
        transactions: [[...TRANSACTIONS_TAB.header]],
        categories: [[...CATEGORIES_TAB.header]],
        sync_log: [[...SYNC_LOG_TAB.header]],
      },
    });
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    cat(web, "Cafe");
    web.svc.checkpoints.create({ at: NOV1, amount: 7 });
    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: true, pushed: 2 });
    expect(sheets.tabTitles()).toEqual([
      "transactions",
      "categories",
      "sync_log",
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
    expectConverged(sheets, web);
  });

  it("a wrong balance_checkpoints header halts before any write", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    await web.runner.run();
    sheets.editCell(TAB_CHECKPOINTS, "B1", "Số tiền");
    web.svc.checkpoints.create({ at: NOV1, amount: 7 });
    sheets.resetCalls();
    expect(await web.runner.run()).toMatchObject({
      ok: false,
      errorCode: "SYNC_HEADER_MISMATCH",
    });
    expect(sheets.calls.map((c) => c.op)).toEqual(["batchGet"]);
    expect(sheets.rows(TAB_CHECKPOINTS)).toHaveLength(1);
  });
});
