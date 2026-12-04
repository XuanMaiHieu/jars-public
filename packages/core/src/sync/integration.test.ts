/**
 * End-to-end sync scenarios over the in-memory fake Sheet (S-03 scenarios,
 * now driven by the real runner `createSyncRunner`, S-04).
 *
 * Each device = its own better-sqlite3 `:memory:` DB (real migrations) + a
 * runner (shared harness in `test-support/harness.ts`). Records are written
 * straight into the DB with explicit ids and strictly increasing
 * timestamps, so the scenarios stay deterministic.
 */
import { categories, transactions } from "@jars/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { SyncResult } from "../domain/types";
import { createFakeSheets, type FakeSheets } from "../sheets/fake-sheets";
import { CATEGORIES_TAB, TRANSACTIONS_TAB } from "../sheets/specs";
import { readLocalSnapshot } from "./local-store";
import {
  type CategoryRecord,
  categoryContentEqual,
  isEmptyPlan,
  type SyncPlan,
  summarizePlan,
  type TransactionRecord,
  transactionContentEqual,
} from "./reconcile";
import { SYNC_LOG_RANGE } from "./runner";
import {
  type Dev,
  expectConverged,
  intercept,
  makeClock,
  makeDev,
  sheetRecords,
  uid,
} from "./test-support/harness";

// ---------------------------------------------------------------------------
// devices

interface Device extends Dev {
  name: "web" | "android";
  /** Runs once after the next batchGet (before any write). */
  between: { fn: (() => void) | null };
  readonly cats: Map<string, CategoryRecord>;
  readonly txns: Map<string, TransactionRecord>;
}
/** Strictly increasing ISO UTC ms instants (a global test clock). */
const clock = makeClock(1000);
const ts = clock.now;

function device(name: Device["name"], sheets: FakeSheets): Device {
  const between: Device["between"] = { fn: null };
  const port = intercept(
    sheets,
    () => undefined,
    (op) => {
      if (op !== "batchGet") return;
      const f = between.fn;
      between.fn = null;
      f?.();
    },
  );
  const dev = makeDev(name, port, clock, { deviceId: `device-${name}` });
  return Object.defineProperties(Object.assign(dev, { name, between }), {
    cats: {
      get: () =>
        new Map(readLocalSnapshot(dev.db).categories.map((c) => [c.id, c])),
    },
    txns: {
      get: () =>
        new Map(readLocalSnapshot(dev.db).transactions.map((t) => [t.id, t])),
    },
  }) as Device;
}
function mkCat(
  d: Device,
  n: number,
  name: string,
  type: CategoryRecord["type"] = "expense",
): CategoryRecord {
  const c: CategoryRecord = {
    id: uid(n),
    name,
    type,
    icon: null,
    color: null,
    sortOrder: 0,
    updatedAt: ts(),
    deletedAt: null,
    origin: d.name,
  };
  d.db.insert(categories).values(c).run();
  return c;
}
function mkTxn(
  d: Device,
  n: number,
  categoryId: string,
  amount: number,
  note: string | null = null,
): TransactionRecord {
  const t: TransactionRecord = {
    id: uid(n),
    occurredAt: "2026-11-14T08:56:00+07:00",
    categoryId,
    amount,
    note,
    updatedAt: ts(),
    deletedAt: null,
    origin: d.name,
  };
  d.db.insert(transactions).values(t).run();
  return t;
}
function edit(d: Device, id: string, patch: Partial<TransactionRecord>): void {
  d.db
    .update(transactions)
    .set({ ...patch, updatedAt: ts(), origin: d.name })
    .where(eq(transactions.id, id))
    .run();
}
function softDelete(d: Device, id: string): void {
  const u = ts();
  edit(d, id, { deletedAt: u });
}
interface CycleResult {
  result: SyncResult;
  plan: SyncPlan;
  summary: ReturnType<typeof summarizePlan>;
}
interface SyncOptions {
  /** Runs after the read, before any write: the owner touches the sheet. */
  between?: () => void;
}
/** One forced runner cycle; throws if it failed (scenarios expect success). */
async function syncOnce(
  d: Device,
  opts: SyncOptions = {},
): Promise<CycleResult> {
  d.between.fn = opts.between ?? null;
  d.lastPlan = null;
  const result = await d.runner.run({ force: true });
  if (!result.ok) throw new Error(`${d.name}: ${result.error}`);
  const plan: SyncPlan | null = d.lastPlan;
  if (plan === null) throw new Error("no plan");
  return { result, plan, summary: summarizePlan(plan) };
}
// ---------------------------------------------------------------------------
// assertions

/** Latest record per id on the sheet (duplicate rows tolerated). */
function newest<T extends { id: string; updatedAt: string }>(
  rs: { record: T }[],
): Map<string, T> {
  const m = new Map<string, T>();
  for (const { record } of rs) {
    const p = m.get(record.id);
    if (!p || Date.parse(record.updatedAt) > Date.parse(p.updatedAt)) {
      m.set(record.id, record);
    }
  }
  return m;
}

function expectSame<T>(
  a: Map<string, T>,
  b: Map<string, T>,
  eq: (x: T, y: T) => boolean,
  label: string,
) {
  expect([...a.keys()].sort(), label).toEqual([...b.keys()].sort());
  for (const [id, x] of a) {
    const y = b.get(id);
    expect(y !== undefined && eq(x, y), `${label} ${id}`).toBe(true);
  }
}

/**
 * Requests of ONE cycle must stay in quota: 1 read, ≤ 5 writes
 * (1 batchUpdate, ≤ 3 data appends, ≤ 1 sync_log append).
 */
async function cycle(
  d: Device,
  sheets: FakeSheets,
  opts?: SyncOptions,
): Promise<CycleResult> {
  sheets.resetCalls();
  const r = await syncOnce(d, opts);
  const { reads, writes } = sheets.requestCount();
  // first cycle of a device also pays ensureTabs (≤ 2 reads + 2 writes), once.
  const first = sheets.calls.some((c) => c.op === "ensureTabs");
  const ensure = sheets.calls.find((c) => c.op === "ensureTabs");
  expect(reads - (ensure?.reads ?? 0), "reads per cycle").toBe(1);
  expect(
    writes - (ensure?.writes ?? 0),
    "writes per cycle",
  ).toBeLessThanOrEqual(5);
  if (!first)
    expect(sheets.calls.filter((c) => c.op === "ensureTabs")).toHaveLength(0);
  return r;
}

// ---------------------------------------------------------------------------

describe("sync over the fake sheet (real runner)", () => {
  it("first sync into an empty spreadsheet: creates tabs + headers, then rows", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const food = mkCat(web, 1, "Ăn uống");
    const pay = mkCat(web, 2, "Lương", "income");
    mkTxn(web, 10, food.id, 28000, "phở");
    mkTxn(web, 11, pay.id, 1_500_000);

    const r = await cycle(web, sheets);
    expect(r.summary).toEqual({ pulled: 0, pushed: 4, conflicts: 0 });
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
    expect(sheets.rows("transactions")[0]).toEqual([
      ...TRANSACTIONS_TAB.header,
    ]);
    expect(sheets.rows("categories")[0]).toEqual([...CATEGORIES_TAB.header]);
    expect(sheets.rows("transactions")).toHaveLength(3);
    expect(sheets.rows("categories")).toHaveLength(3);
    // display columns: expense negative, income positive; machine columns numeric
    const [, t1, t2] = sheets.rows("transactions");
    expect(t1?.slice(0, 4)).toEqual([
      "14/11/2026 08:56",
      "Ăn uống",
      "phở",
      -28000,
    ]);
    expect(t2?.[3]).toBe(1_500_000);
    expect(typeof t1?.[7]).toBe("number"); // amount stays a number
    expectConverged(sheets, web);

    // idempotent: the next cycle is a pure read
    const again = await cycle(web, sheets);
    expect(isEmptyPlan(again.plan)).toBe(true);
    expect(sheets.requestCount()).toEqual({ reads: 1, writes: 0, total: 1 });
  });

  it("Android first run: empty local pulls everything, writes only its sync_log row", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const c = mkCat(web, 1, "Cafe");
    mkTxn(web, 10, c.id, 45000, "cà phê");
    mkTxn(web, 11, c.id, 30000);
    softDelete(web, uid(11));
    await cycle(web, sheets);

    const android = device("android", sheets);
    const before = JSON.stringify(sheets.rows("transactions"));
    const r = await cycle(android, sheets);
    expect(r.summary).toEqual({ pulled: 3, pushed: 0, conflicts: 0 });
    expect(android.cats.size).toBe(1);
    expect(android.txns.size).toBe(2); // soft-deleted row comes along
    expect(android.txns.get(uid(11))?.deletedAt).not.toBeNull();
    expect(JSON.stringify(sheets.rows("transactions"))).toBe(before);
    expectSame(web.txns, android.txns, transactionContentEqual, "web/android");
    expect(
      sheets.calls
        .filter((c) => c.writes > 0 && c.op !== "ensureTabs")
        .map((c) => c.ranges),
    ).toEqual([[SYNC_LOG_RANGE]]);
  });

  it("two devices converge within 2 cycles each (edits, adds, soft delete, LWW)", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const android = device("android", sheets);
    const food = mkCat(web, 1, "Ăn");
    mkTxn(web, 10, food.id, 10000);
    mkTxn(web, 11, food.id, 20000);
    mkTxn(web, 12, food.id, 30000);
    await cycle(web, sheets);
    await cycle(android, sheets);

    // offline divergence
    edit(web, uid(10), { amount: 11000 });
    edit(android, uid(10), { amount: 12000 }); // later → wins
    softDelete(android, uid(11));
    mkTxn(web, 20, food.id, 5000, "web new");
    mkTxn(android, 21, food.id, 6000, "android new");
    mkCat(android, 2, "Xăng");
    edit(web, uid(12), { note: "edited on web" });

    await cycle(web, sheets);
    await cycle(android, sheets);
    await cycle(web, sheets);
    // convergence after ≤ 2 cycles per device: the next cycles change nothing
    const w = await cycle(web, sheets);
    const a = await cycle(android, sheets);
    expect(isEmptyPlan(w.plan) && isEmptyPlan(a.plan)).toBe(true);
    expectSame(web.txns, android.txns, transactionContentEqual, "txns");
    expectSame(web.cats, android.cats, categoryContentEqual, "cats");
    expect(web.txns.get(uid(10))?.amount).toBe(12000);
    expect(web.txns.get(uid(11))?.deletedAt).not.toBeNull();
    expect(android.txns.get(uid(12))?.note).toBe("edited on web");
    expect(web.txns.size).toBe(5);
    expectConverged(sheets, web, android);
  });

  it("a hand-typed row (A–D only) is reported malformed and left untouched", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const c = mkCat(web, 1, "Cafe");
    mkTxn(web, 10, c.id, 45000);
    await cycle(web, sheets);

    // owner types a row below the data: only the human columns
    sheets.editCell("transactions", "A3", "15/11/2026 09:00");
    sheets.editCell("transactions", "B3", "Cafe");
    sheets.editCell("transactions", "C3", "gõ tay");
    sheets.editCell("transactions", "D3", -9000);
    const typed = [...(sheets.rows("transactions")[2] ?? [])];

    mkTxn(web, 11, c.id, 1000); // something to push in the same cycle
    const r = await cycle(web, sheets);
    const mal = r.plan.conflicts.filter(
      (x) => x.reason === "MALFORMED_REMOTE_ROW",
    );
    expect(mal).toHaveLength(1);
    expect(mal[0]).toMatchObject({ rowIndex: 3, id: null, repaired: false });
    // untouched, and the new row was appended AFTER it
    expect(sheets.rows("transactions")[2]).toEqual(typed);
    expect(sheets.rows("transactions")[3]?.[4]).toBe(uid(11));
    expect(web.txns.size).toBe(2); // never pulled
    // stays reported, stays untouched, no churn
    const r2 = await cycle(web, sheets);
    expect(isEmptyPlan(r2.plan)).toBe(true);
    expect(
      r2.plan.conflicts.some((x) => x.reason === "MALFORMED_REMOTE_ROW"),
    ).toBe(true);
    expect(sheets.rows("transactions")[2]).toEqual(typed);
  });

  it("a manual sort between read and write is healed by the next cycle", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const android = device("android", sheets);
    const c = mkCat(web, 1, "Ăn");
    mkTxn(web, 10, c.id, 1000);
    mkTxn(web, 11, c.id, 2000);
    mkTxn(web, 12, c.id, 3000);
    await cycle(web, sheets);
    await cycle(android, sheets);

    edit(web, uid(10), { amount: 1111 }); // row 2 will be updated by index
    const r = await cycle(web, sheets, {
      // owner sorts by id DESC while the cycle is in flight: row 2 now holds #12
      between: () => sheets.sortRows("transactions", 5, { descending: true }),
    });
    expect(r.plan.transactions.pushUpdate.map((u) => u.rowIndex)).toEqual([2]);
    // the stale-index write clobbered #12's row; sheet now lacks #12 / has dup #10
    const s1 = sheetRecords(sheets);
    expect(newest(s1.txns.rows).has(uid(12))).toBe(false);

    // next cycle: duplicate id reported, #12 re-pushed from local
    const heal = await cycle(web, sheets);
    expect(
      heal.plan.conflicts.some((x) => x.reason === "DUPLICATE_REMOTE_ID"),
    ).toBe(true);
    expect(heal.plan.transactions.pushAppend.map((t) => t.id)).toEqual([
      uid(12),
    ]);
    expectConverged(sheets, web);

    // the other device converges to the same data and nothing is lost
    await cycle(android, sheets);
    await cycle(web, sheets);
    expectSame(web.txns, android.txns, transactionContentEqual, "txns");
    expect(android.txns.get(uid(10))?.amount).toBe(1111);
    expect(android.txns.get(uid(12))?.amount).toBe(3000);
    const quiet = await cycle(android, sheets);
    expect(isEmptyPlan(quiet.plan)).toBe(true);
  });

  it("a NETWORK failure on batchGet changes nothing, the next cycle recovers", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const android = device("android", sheets);
    const c = mkCat(web, 1, "Cafe");
    mkTxn(web, 10, c.id, 45000);
    await cycle(web, sheets);
    await cycle(android, sheets);
    mkTxn(web, 11, c.id, 1000);
    const sheetBefore = JSON.stringify([
      sheets.rows("transactions"),
      sheets.rows("categories"),
    ]);
    const localBefore = JSON.stringify([...web.txns]);

    sheets.failNext({ op: "batchGet", kind: "NETWORK" });
    sheets.resetCalls();
    const failed = await web.runner.run({ force: true });
    expect(failed).toMatchObject({ ok: false, errorCode: "SYNC_NETWORK" });
    expect(web.runner.status().nextAllowedAt).not.toBeNull(); // backoff
    // 1 read (failed); no sync_log append for a network error
    expect(sheets.requestCount()).toEqual({ reads: 1, writes: 0, total: 1 });
    expect(JSON.stringify([...web.txns])).toBe(localBefore);
    expect(
      JSON.stringify([sheets.rows("transactions"), sheets.rows("categories")]),
    ).toBe(sheetBefore);

    const r = await cycle(web, sheets);
    expect(r.summary.pushed).toBe(1);
    await cycle(android, sheets);
    expectSame(web.txns, android.txns, transactionContentEqual, "txns");
  });

  it("a crash mid batchUpdate (partial write) is healed by the next cycles", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const android = device("android", sheets);
    const c = mkCat(web, 1, "Cafe");
    for (let i = 0; i < 3; i++) mkTxn(web, 10 + i, c.id, 1000 * (i + 1));
    await cycle(web, sheets);
    await cycle(android, sheets);

    for (let i = 0; i < 3; i++) edit(web, uid(10 + i), { amount: 9000 + i });
    sheets.failAfterPartialWrite({ applyUpdates: 2 });
    const localBefore = JSON.stringify([...web.txns]);
    expect(await web.runner.run({ force: true })).toMatchObject({
      ok: false,
      errorCode: "SYNC_NETWORK",
    });
    expect(JSON.stringify([...web.txns])).toBe(localBefore);
    // sheet is half-updated, local untouched
    const s = sheetRecords(sheets);
    expect(
      [...newest(s.txns.rows).values()].map((t) => t.amount).sort(),
    ).toEqual([3000, 9000, 9001]);

    await cycle(web, sheets);
    await cycle(android, sheets);
    expect([...android.txns.values()].map((t) => t.amount).sort()).toEqual([
      9000, 9001, 9002,
    ]);
    expectConverged(sheets, web, android);
  });

  it("a lost append response (written, error returned) does not duplicate rows", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const c = mkCat(web, 1, "Cafe");
    await cycle(web, sheets);
    mkTxn(web, 10, c.id, 1000);
    sheets.failNext({ op: "append", kind: "NETWORK", applyBeforeFail: true });
    // 1st append is the (empty, skipped) categories one; the failing one is transactions
    expect(await web.runner.run({ force: true })).toMatchObject({
      ok: false,
      errorCode: "SYNC_NETWORK",
    });
    expect(sheets.rows("transactions")).toHaveLength(2); // written despite the error
    const r = await cycle(web, sheets);
    expect(isEmptyPlan(r.plan)).toBe(true); // already on the sheet: nothing re-appended
    expect(sheets.rows("transactions")).toHaveLength(2);
  });

  it("a wrong header stops the cycle before anything is written", async () => {
    const sheets = createFakeSheets({
      tabs: { transactions: [["x", "y"]] },
    });
    const web = device("web", sheets);
    mkCat(web, 1, "Cafe");
    expect(await web.runner.run({ force: true })).toMatchObject({
      ok: false,
      errorCode: "SYNC_HEADER_MISMATCH",
    });
    expect(sheets.rows("transactions")).toEqual([["x", "y"]]);
    expect(sheets.tabTitles()).toEqual(["transactions"]);
  });

  it("request counts per cycle stay within quota: 1 read + ≤ 4 writes (busy cycle)", async () => {
    const sheets = createFakeSheets();
    const web = device("web", sheets);
    const android = device("android", sheets);
    const c = mkCat(web, 1, "Cafe");
    for (let i = 0; i < 20; i++) mkTxn(web, 10 + i, c.id, 1000 + i);
    await cycle(web, sheets);
    await cycle(android, sheets);
    // both sides change categories AND transactions: update + 2 appends
    edit(web, uid(10), { amount: 1 });
    mkCat(web, 2, "Xăng");
    mkTxn(web, 50, c.id, 5);
    mkCat(android, 3, "Điện");
    mkTxn(android, 51, uid(3), 7);
    edit(android, uid(11), { amount: 2 });
    for (const d of [web, android, web, android]) {
      sheets.resetCalls();
      await cycle(d, sheets);
      const n = sheets.requestCount();
      expect(n.reads).toBe(1);
      expect(n.writes).toBeLessThanOrEqual(4);
    }
    expectSame(web.txns, android.txns, transactionContentEqual, "txns");
    expectSame(web.cats, android.cats, categoryContentEqual, "cats");
  });
});
