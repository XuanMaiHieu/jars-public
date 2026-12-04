/**
 * Sync runner (S-04) on better-sqlite3 `:memory:` + real migrations +
 * FakeSheets. Scenario-level convergence lives in `integration.test.ts`;
 * this file covers the runner's own contract: lock, backoff, sync_log,
 * meta, quota, two-phase names, compare-and-set and the fault matrix.
 */
import { categories } from "@jars/db";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type JarsDb, runTx } from "../db";
import { LocalDataService } from "../local-data-service";
import { CLOCK_SKEW_HINT } from "../sheets/errors";
import {
  createFakeSheets,
  type FakeOp,
  type InjectedErrorKind,
} from "../sheets/fake-sheets";
import {
  SYNC_LOG_TAB,
  TAB_CATEGORIES,
  TAB_CHECKPOINTS,
  TAB_SYNC_LOG,
  TAB_TRANSACTIONS,
} from "../sheets/specs";
import {
  applyLocalWrites,
  getMeta,
  META_DEVICE_ID,
  META_LAST_ERROR,
  META_LAST_SYNC_AT,
  META_LAST_SYNC_STATUS,
  readLocalSnapshot,
  temporaryCategoryName,
} from "./local-store";
import type { LocalWrite } from "./reconcile";
import { createSyncRunner, SYNC_BACKOFF_MS, SYNC_LOG_RANGE } from "./runner";
import {
  cat,
  dump,
  expectConverged,
  failLocalApply,
  intercept,
  makeClock,
  makeDev,
  nextId,
  OCC,
  openDb,
  quiet,
  restart,
  sheetRecords,
  txn,
  uid,
} from "./test-support/harness";

// ---------------------------------------------------------------------------

describe("first sync / first run", () => {
  it("first sync into an empty spreadsheet: tabs, rows, sync_log, meta", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const food = cat(web, "Ăn uống");
    const pay = cat(web, "Lương", "income");
    txn(web, food.id, 28000, "phở");
    txn(web, pay.id, 1_500_000);

    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: true, pulled: 0, pushed: 4, conflicts: 0 });
    expect(sheets.tabTitles()).toEqual([
      TAB_TRANSACTIONS,
      TAB_CATEGORIES,
      TAB_SYNC_LOG,
      TAB_CHECKPOINTS,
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
    expect(sheets.rows(TAB_TRANSACTIONS)).toHaveLength(3);
    expect(sheets.rows(TAB_CATEGORIES)).toHaveLength(3);
    const display = sheets.rows(TAB_TRANSACTIONS).map((row) => row[3]);
    expect(display.slice(1).sort()).toEqual([-28000, 1_500_000].sort());
    expectConverged(sheets, web);

    // sync_log: header + one row
    const log = sheets.rows(TAB_SYNC_LOG);
    expect(log[0]).toEqual([...SYNC_LOG_TAB.header]);
    expect(log).toHaveLength(2);
    const deviceId = getMeta(web.db, META_DEVICE_ID);
    expect(deviceId).toMatch(/^[0-9a-f-]{36}$/);
    expect(log[1]?.slice(0, 8)).toEqual([
      r.startedAt,
      "web",
      deviceId,
      0,
      4,
      0,
      r.durationMs,
      "ok",
    ]);

    // meta
    expect(getMeta(web.db, META_LAST_SYNC_AT)).toBe(r.startedAt);
    expect(getMeta(web.db, META_LAST_SYNC_STATUS)).toBe("ok");
    expect(getMeta(web.db, META_LAST_ERROR)).toBe("");
    const st = web.runner.status();
    expect(st).toMatchObject({
      configured: true,
      running: false,
      lastSyncAt: r.startedAt,
      lastResult: r,
      nextAllowedAt: null,
      blockedReason: null,
    });
    expect(st.recentLogs).toHaveLength(1);

    // the next cycle is one read, no write, no ensureTabs, no sync_log row
    sheets.resetCalls();
    const again = await web.runner.run();
    expect(quiet(again)).toBe(true);
    expect(sheets.calls.map((c) => c.op)).toEqual(["batchGet"]);
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(2);
    expect(getMeta(web.db, META_DEVICE_ID)).toBe(deviceId); // stable
  });

  it("Android first run: empty DB pulls everything (soft-deleted included)", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const c = cat(web, "Cafe");
    txn(web, c.id, 45000, "cà phê");
    const gone = txn(web, c.id, 30000);
    web.svc.transactions.softDelete(gone.id);
    await web.runner.run();

    const android = makeDev("android", sheets, clock);
    const before = JSON.stringify([
      sheets.rows(TAB_TRANSACTIONS),
      sheets.rows(TAB_CATEGORIES),
    ]);
    sheets.resetCalls();
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, pulled: 3, pushed: 0, conflicts: 0 });
    expect(
      JSON.stringify([
        sheets.rows(TAB_TRANSACTIONS),
        sheets.rows(TAB_CATEGORIES),
      ]),
    ).toBe(before);
    // only write = its sync_log row
    expect(
      sheets.calls.filter((x) => x.writes > 0).map((x) => [x.op, x.ranges[0]]),
    ).toEqual([["append", `${TAB_SYNC_LOG}!A:I`]]);
    const l = dump(android.db);
    expect(l.txns.find((t) => t.id === gone.id)?.deletedAt).not.toBeNull();
    // verbatim: updated_at / origin preserved (not restamped by a service)
    expect(l).toEqual(dump(web.db));
    expect(getMeta(android.db, META_DEVICE_ID)).not.toBe(
      getMeta(web.db, META_DEVICE_ID),
    );
    expectConverged(sheets, web, android);
  });

  it("deviceId option seeds meta once; stored meta wins afterwards", async () => {
    const sheets = createFakeSheets();
    const db = openDb();
    const r1 = createSyncRunner({
      db,
      sheets,
      origin: "web",
      deviceId: "dev-A",
    });
    await r1.run();
    expect(getMeta(db, META_DEVICE_ID)).toBe("dev-A");
    const r2 = createSyncRunner({
      db,
      sheets,
      origin: "web",
      deviceId: "dev-B",
    });
    await r2.run({ force: true });
    expect(getMeta(db, META_DEVICE_ID)).toBe("dev-A");
  });
});

// ---------------------------------------------------------------------------

describe("two devices through one sheet", () => {
  it("converge: LWW edits, same-name merge, different-type rename, rename", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const food = cat(web, "Ăn");
    const t1 = txn(web, food.id, 10000);
    await web.runner.run();
    await android.runner.run();

    // offline divergence
    web.svc.transactions.update(t1.id, { amount: 11000 });
    android.svc.transactions.update(t1.id, { amount: 12000 }); // later → wins
    const cafeW = cat(web, "Cafe");
    const cafeA = cat(android, "cafe"); // same key, same type → merge
    const tw = txn(web, cafeW.id, 1000, "web cafe");
    const ta = txn(android, cafeA.id, 2000, "android cafe");
    cat(web, "Thưởng", "income");
    cat(android, "thưởng", "expense"); // same key, other type → rename
    android.svc.categories.update(food.id, { name: "Ăn uống" });

    for (const d of [web, android, web, android]) {
      expect((await d.runner.run()).ok).toBe(true);
    }
    expect(quiet(await web.runner.run())).toBe(true);
    expect(quiet(await android.runner.run())).toBe(true);
    expectConverged(sheets, web, android);

    const live = web.svc.categories.list();
    const names = live.map((c) => c.name).sort();
    expect(names).toEqual(
      [
        "Ăn uống",
        cafeW.id < cafeA.id ? "Cafe" : "cafe",
        "Thưởng",
        "thưởng (chi)",
      ]
        .map((n) => n.normalize("NFC"))
        .sort(),
    );
    const [winner] = [cafeW.id, cafeA.id].sort();
    const l = dump(web.db);
    expect(l.txns.find((t) => t.id === tw.id)?.categoryId).toBe(winner);
    expect(l.txns.find((t) => t.id === ta.id)?.categoryId).toBe(winner);
    expect(l.txns.find((t) => t.id === t1.id)?.amount).toBe(12000);
  });

  it("name swap, then a 3-way rotation, through the runner (two-phase write)", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const a = cat(web, "A");
    const b = cat(web, "B");
    const c = cat(web, "C");
    await web.runner.run();
    await android.runner.run();

    // swap A <-> B on web (via a temporary name, as a user would)
    web.svc.categories.update(a.id, { name: "tmp" });
    web.svc.categories.update(b.id, { name: "A" });
    web.svc.categories.update(a.id, { name: "B" });
    expect((await web.runner.run()).ok).toBe(true);
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, pulled: 2 });
    const names = () =>
      Object.fromEntries(
        android.svc.categories.list().map((x) => [x.id, x.name]),
      );
    expect(names()).toEqual({ [a.id]: "B", [b.id]: "A", [c.id]: "C" });

    // rotation of three: A→B→C→A
    web.svc.categories.update(a.id, { name: "x1" });
    web.svc.categories.update(b.id, { name: "x2" });
    web.svc.categories.update(c.id, { name: "x3" });
    web.svc.categories.update(a.id, { name: "C" });
    web.svc.categories.update(b.id, { name: "B" });
    web.svc.categories.update(c.id, { name: "A" });
    // android also renames something unrelated in the same window
    await web.runner.run();
    expect((await android.runner.run()).ok).toBe(true);
    expect(names()).toEqual({ [a.id]: "C", [b.id]: "B", [c.id]: "A" });
    expectConverged(sheets, web, android);
  });
});

describe("applyLocalWrites", () => {
  function seed(db: JarsDb) {
    const at = "2026-11-14T01:00:00.000Z";
    const mk = (n: number, name: string) => ({
      id: uid(n),
      name,
      type: "expense" as const,
      icon: null,
      color: null,
      sortOrder: 0,
      updatedAt: at,
      deletedAt: null,
      origin: "web" as const,
    });
    db.insert(categories)
      .values([mk(1, "A"), mk(2, "B")])
      .run();
    return mk;
  }

  it("a naive single-phase swap violates the live-name unique index", () => {
    const db = openDb();
    seed(db);
    expect(() =>
      runTx(db, (tx) => {
        tx.update(categories)
          .set({ name: "B" })
          .where(eq(categories.id, uid(1)))
          .run();
      }),
    ).toThrow(/UNIQUE/);
  });

  it("swaps names in one transaction and keeps every field verbatim", () => {
    const db = openDb();
    const mk = seed(db);
    const snapshot = readLocalSnapshot(db);
    const later = "2026-11-14T02:00:00.000Z";
    const writes: LocalWrite[] = [
      {
        table: "categories",
        op: "update",
        record: { ...mk(1, "B"), updatedAt: later, origin: "android" },
      },
      {
        table: "categories",
        op: "update",
        record: { ...mk(2, "A"), updatedAt: later, origin: "android" },
      },
    ];
    const r = runTx(db, (tx) => applyLocalWrites(tx, writes, snapshot));
    expect(r).toEqual({ applied: 2, skipped: [] });
    const rows = readLocalSnapshot(db).categories.sort((x, y) =>
      x.id < y.id ? -1 : 1,
    );
    expect(rows.map((x) => [x.name, x.updatedAt, x.origin])).toEqual([
      ["B", later, "android"],
      ["A", later, "android"],
    ]);
    expect(rows.some((x) => x.name === temporaryCategoryName(x.id))).toBe(
      false,
    );
  });

  it("compare-and-set: rows changed after the snapshot are skipped", () => {
    const db = openDb();
    const mk = seed(db);
    const snapshot = readLocalSnapshot(db);
    // a user edit lands after the snapshot
    db.update(categories)
      .set({ color: "#112233", updatedAt: "2026-11-14T03:00:00.000Z" })
      .where(eq(categories.id, uid(1)))
      .run();
    const w: LocalWrite = {
      table: "categories",
      op: "update",
      record: { ...mk(1, "A2"), updatedAt: "2026-11-14T02:00:00.000Z" },
    };
    const dupInsert: LocalWrite = {
      table: "categories",
      op: "insert",
      record: mk(2, "B"),
    };
    const r = runTx(db, (tx) => applyLocalWrites(tx, [w, dupInsert], snapshot));
    expect(r.applied).toBe(0);
    expect(r.skipped).toEqual([w, dupInsert]);
    const one = readLocalSnapshot(db).categories.find((x) => x.id === uid(1));
    expect(one).toMatchObject({ name: "A", color: "#112233" });
  });
});

// ---------------------------------------------------------------------------

describe("sheet maintenance and quota", () => {
  it("blanks a stale duplicate row (A:L empty strings) and stays quiet", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const c = cat(web, "Cafe");
    txn(web, c.id, 1000);
    txn(web, c.id, 2000);
    await web.runner.run();
    // owner copy-pastes row 2 at the bottom (same id, same updated_at)
    const copy = sheets.rows(TAB_TRANSACTIONS)[1] ?? [];
    await sheets.append(`${TAB_TRANSACTIONS}!A:L`, [copy]);
    expect(sheets.lastRow(TAB_TRANSACTIONS)).toBe(4);

    sheets.resetCalls();
    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: true, pulled: 0, pushed: 1, conflicts: 1 });
    const upd = sheets.calls.find((x) => x.op === "batchUpdate");
    expect(upd?.ranges).toEqual([`${TAB_TRANSACTIONS}!A4:L4`]);
    expect(sheets.rows(TAB_TRANSACTIONS)).toHaveLength(3); // row 4 blank now
    expect(sheetRecords(sheets).txns.rows).toHaveLength(2);
    expectConverged(sheets, web);
    expect(quiet(await web.runner.run())).toBe(true);
  });

  it("quota: busy cycle = 1 read + 4 writes; quiet cycle = 1 read", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const c = cat(web, "Cafe");
    const ts = [1, 2, 3].map((n) => txn(web, c.id, n * 1000));
    await web.runner.run();
    await android.runner.run();
    // web: updates + appends on both tabs; android: things to pull
    web.svc.transactions.update(ts[0]?.id ?? "", { amount: 1 });
    web.svc.categories.update(c.id, { color: "#000000" });
    cat(web, "Xăng");
    txn(web, c.id, 5);
    for (const d of [web, android]) {
      sheets.resetCalls();
      const r = await d.runner.run();
      expect(r.ok).toBe(true);
      const n = sheets.requestCount();
      expect(n.reads).toBe(1);
      expect(n.writes).toBeLessThanOrEqual(4);
      if (d === web) {
        expect(sheets.calls.map((x) => x.op)).toEqual([
          "batchGet",
          "batchUpdate",
          "append",
          "append",
          "append",
        ]);
        expect(n.writes).toBe(4);
        // categories' rows before transactions' in the batchUpdate
        expect(sheets.calls[1]?.ranges).toEqual([
          `${TAB_CATEGORIES}!A2:I2`,
          `${TAB_TRANSACTIONS}!A2:L2`,
        ]);
        // appends anchored at the last row of the read (header + 1, header + 3)
        expect(sheets.calls[2]?.ranges).toEqual([`${TAB_CATEGORIES}!A2:I`]);
        expect(sheets.calls[3]?.ranges).toEqual([`${TAB_TRANSACTIONS}!A4:L`]);
      }
    }
    sheets.resetCalls();
    expect(quiet(await web.runner.run())).toBe(true);
    expect(sheets.requestCount()).toEqual({ reads: 1, writes: 0, total: 1 });
    expectConverged(sheets, web, android);
  });
});

// ---------------------------------------------------------------------------

describe("sync_log", () => {
  it("is appended only when something happened, or on error", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    await web.runner.run(); // empty DB, empty sheet: nothing happened
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(1); // header only
    await web.runner.run();
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(1);
    cat(web, "Cafe");
    await web.runner.run();
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(2);
    // network-class error: no append attempt (it would fail too)
    sheets.failNext({ op: "batchGet", kind: "SERVER" });
    sheets.resetCalls();
    const n = await web.runner.run();
    expect(n).toMatchObject({ ok: false, errorCode: "SYNC_NETWORK" });
    expect(sheets.calls.map((x) => x.op)).toEqual(["batchGet"]);
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(2);
    expect(getMeta(web.db, META_LAST_SYNC_STATUS)).toBe("error");
    expect(getMeta(web.db, META_LAST_ERROR)).toBe(n.error);
    // other errors (here: the local DB) are logged
    failLocalApply(web.db);
    cat(web, "Xăng");
    const e = await web.runner.run({ force: true });
    expect(e).toMatchObject({ ok: false, errorCode: "INTERNAL" });
    const rows = sheets.rows(TAB_SYNC_LOG);
    expect(rows).toHaveLength(3);
    expect(rows[2]?.[7]).toBe("error");
    expect(String(rows[2]?.[8])).toContain("boom");
    expect(web.runner.status().recentLogs.map((x) => x.status)).toEqual([
      "error",
      "error",
      "ok",
    ]);
  });

  it("conflicts alone (persistent hand-typed row) add no sync_log rows; status shows them", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    cat(web, "Cafe");
    await web.runner.run();
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(2);
    // owner types a row by hand (display columns only): malformed forever
    sheets.editCell(TAB_TRANSACTIONS, "A2", "15/11/2026 09:00");
    sheets.editCell(TAB_TRANSACTIONS, "D2", -9000);
    for (let i = 0; i < 5; i++) {
      const r = await web.runner.run({ force: true });
      expect(r).toMatchObject({ ok: true, pulled: 0, pushed: 0, conflicts: 1 });
    }
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(2); // still header + 1
    expect(web.runner.status().conflicts).toEqual([
      { reason: "MALFORMED_REMOTE_ROW", count: 1 },
    ]);
    // a real change is logged again (with the conflict count)
    cat(web, "Xăng");
    await web.runner.run();
    const log = sheets.rows(TAB_SYNC_LOG);
    expect(log).toHaveLength(3);
    expect(log[2]?.slice(3, 6)).toEqual([0, 1, 1]);
  });

  it("AUTH / NETWORK errors make no sync_log append attempt", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    cat(web, "Cafe");
    await web.runner.run();
    for (const kind of ["NETWORK", "RATE_LIMIT", "AUTH"] as const) {
      cat(web, `C ${kind}`);
      sheets.failNext({ op: "append", kind }); // the categories append
      sheets.resetCalls();
      const r = await web.runner.run({ force: true });
      expect(r.ok).toBe(false);
      expect(sheets.calls.map((x) => x.op)).toEqual(["batchGet", "append"]);
    }
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(2);
    expect(web.runner.status().recentLogs).toHaveLength(4); // still visible
  });

  it("a failing log append after an ERROR cycle never hides the original error", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    cat(web, "Cafe");
    await web.runner.run();
    failLocalApply(web.db);
    cat(web, "Xăng");
    const port = intercept(sheets, (op, _i, args) => {
      if (op === "append" && args[0] === SYNC_LOG_RANGE) {
        sheets.failNext({ op: "append", kind: "SERVER" });
      }
    });
    const w = restart(web, port);
    const r = await w.runner.run();
    expect(r).toMatchObject({ ok: false, errorCode: "INTERNAL" });
    expect(r.error).toContain("boom"); // the cycle's error, not the log's 503
    expect(w.logs.map((l) => l.event)).toContain("sync_log_failed");
    expect(w.runner.status().lastResult).toEqual(r);
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(2);
  });

  it("a failing log append after a successful cycle keeps the cycle ok", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const port = intercept(sheets, (op, _i, args) => {
      if (op === "append" && args[0] === SYNC_LOG_RANGE) {
        sheets.failNext({ op: "append", kind: "NETWORK" });
      }
    });
    const web = makeDev("web", port, clock);
    cat(web, "Cafe");
    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: true, pushed: 1 });
    expect(web.logs.map((l) => l.event)).toContain("sync_log_failed");
    expect(sheets.rows(TAB_SYNC_LOG)).toHaveLength(1);
    expect(web.runner.status().nextAllowedAt).toBeNull();
    expectConverged(sheets, web);
  });
});

// ---------------------------------------------------------------------------

describe("backoff, halt, lock", () => {
  it("retryable errors back off 60s → 2m → 5m → 15m (cap); success resets", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock(0); // manual clock
    const web = makeDev("web", sheets, clock);
    await web.runner.run(); // ensure tabs once
    const failOnce = () => sheets.failNext({ op: "batchGet", kind: "NETWORK" });

    expect(SYNC_BACKOFF_MS).toEqual([60_000, 120_000, 300_000, 900_000]);
    const expectedDelays = [...SYNC_BACKOFF_MS, 900_000, 900_000];
    for (const delay of expectedDelays) {
      failOnce();
      const failedAt = clock.ms();
      const r = await web.runner.run();
      expect(r).toMatchObject({ ok: false, errorCode: "SYNC_NETWORK" });
      expect(web.runner.status().nextAllowedAt).toBe(
        new Date(failedAt + delay).toISOString(),
      );
      // during backoff: returns at once, no request at all
      clock.advance(delay - 1);
      sheets.resetCalls();
      const s = await web.runner.run();
      expect(s).toMatchObject({ ok: false, skipped: "backoff" });
      expect(s.error).toMatch(/Lần thử tiếp theo lúc \d{2}:\d{2}/);
      expect(sheets.calls).toHaveLength(0);
      expect(web.runner.status().lastResult).toEqual(r); // a skip is not a cycle
      clock.advance(1);
    }
    // success resets the schedule
    const ok = await web.runner.run();
    expect(ok.ok).toBe(true);
    expect(web.runner.status().nextAllowedAt).toBeNull();
    failOnce();
    const t = clock.ms();
    await web.runner.run();
    expect(web.runner.status().nextAllowedAt).toBe(
      new Date(t + 60_000).toISOString(),
    );
    // force bypasses the backoff
    const forced = await web.runner.run({ force: true });
    expect(forced.ok).toBe(true);
  });

  it("AUTH halts automatic runs (Vietnamese reason + clock hint) until a forced run", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    cat(web, "Cafe");
    sheets.failNext({ op: "ensureTabs", kind: "AUTH" });
    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: false, errorCode: "SYNC_AUTH" });
    expect(r.error).toContain("Google từ chối quyền truy cập");
    expect(r.error).toContain(CLOCK_SKEW_HINT);
    const st = web.runner.status();
    expect(st.blockedReason).toBe(r.error);
    expect(st.nextAllowedAt).toBeNull();
    clock.advance(3_600_000);
    sheets.resetCalls();
    const s = await web.runner.run();
    expect(s).toMatchObject({
      ok: false,
      skipped: "halted",
      errorCode: "SYNC_AUTH",
    });
    expect(s.error).toContain("Đồng bộ đang dừng");
    expect(sheets.calls).toHaveLength(0);
    // no sync_log attempt while the tabs were never verified
    expect(sheets.tabTitles()).toEqual([]);
    const forced = await web.runner.run({ force: true });
    expect(forced.ok).toBe(true);
    expect(web.runner.status().blockedReason).toBeNull();
  });

  it("a halt survives a forced run that fails retryably; a halting error replaces it", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    cat(web, "Cafe");
    await web.runner.run();
    sheets.failNext({ op: "batchGet", kind: "AUTH" });
    const auth = await web.runner.run({ force: true });
    expect(auth.errorCode).toBe("SYNC_AUTH");
    // "Đồng bộ ngay" while offline: still halted afterwards
    sheets.failNext({ op: "batchGet", kind: "NETWORK" });
    const net = await web.runner.run({ force: true });
    expect(net.errorCode).toBe("SYNC_NETWORK");
    expect(web.runner.status().blockedReason).toBe(auth.error);
    clock.advance(3_600_000);
    expect(await web.runner.run()).toMatchObject({
      skipped: "halted",
      errorCode: "SYNC_AUTH",
    });
    // a new halting error replaces the old one
    sheets.editCell(TAB_CATEGORIES, "B1", "tên");
    const hdr = await web.runner.run({ force: true });
    expect(hdr.errorCode).toBe("SYNC_HEADER_MISMATCH");
    expect(web.runner.status().blockedReason).toBe(hdr.error);
    expect((await web.runner.run()).errorCode).toBe("SYNC_HEADER_MISMATCH");
    // only success clears it
    sheets.editCell(TAB_CATEGORIES, "B1", "name");
    expect((await web.runner.run({ force: true })).ok).toBe(true);
    expect(web.runner.status().blockedReason).toBeNull();
    expect((await web.runner.run()).skipped).toBeUndefined();
  });

  it("HEADER_MISMATCH halts, writes nothing, and re-checks tabs after the fix", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    cat(web, "Cafe");
    await web.runner.run();
    sheets.editCell(TAB_CATEGORIES, "B1", "tên"); // owner edits the header
    const before = JSON.stringify(sheets.rows(TAB_SYNC_LOG));
    cat(web, "Xăng");
    sheets.resetCalls();
    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: false, errorCode: "SYNC_HEADER_MISMATCH" });
    expect(sheets.calls.map((c) => c.op)).toEqual(["batchGet"]);
    expect(JSON.stringify(sheets.rows(TAB_SYNC_LOG))).toBe(before);
    expect((await web.runner.run()).skipped).toBe("halted");
    sheets.editCell(TAB_CATEGORIES, "B1", "name"); // fixed
    sheets.resetCalls();
    const ok = await web.runner.run({ force: true });
    expect(ok.ok).toBe(true);
    expect(sheets.calls[0]?.op).toBe("ensureTabs"); // cache was invalidated
    expectConverged(sheets, web);
  });

  it("ensureTabs runs once per runner; BAD_RESPONSE invalidates the cache", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    await web.runner.run();
    await web.runner.run({ force: true });
    expect(sheets.calls.filter((c) => c.op === "ensureTabs")).toHaveLength(1);
    sheets.failNext({ op: "batchGet", kind: "BAD_RESPONSE" });
    const bad = await web.runner.run();
    expect(bad).toMatchObject({ ok: false, errorCode: "SYNC_REMOTE" });
    expect(bad.error).not.toContain("cục bộ"); // a Sheets error, not local
    expect(web.runner.status().nextAllowedAt).not.toBeNull(); // retryable
    sheets.resetCalls();
    await web.runner.run({ force: true });
    expect(sheets.calls.map((c) => c.op)).toEqual(["ensureTabs", "batchGet"]);
  });

  it("concurrent run() calls share one in-flight cycle", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((res) => {
      release = res;
    });
    const port = intercept(sheets, async (op) => {
      if (op === "batchGet") await gate;
    });
    const web = makeDev("web", port, clock);
    cat(web, "Cafe");
    const p1 = web.runner.run();
    const p2 = web.runner.run({ force: true });
    expect(p2).toBe(p1);
    expect(web.runner.status().running).toBe(true);
    release();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(r2);
    expect(sheets.calls.filter((c) => c.op === "batchGet")).toHaveLength(1);
    expect(web.runner.status().running).toBe(false);
    // the lock is released: a new call starts a new cycle
    await web.runner.run();
    expect(sheets.calls.filter((c) => c.op === "batchGet")).toHaveLength(2);
  });

  it("a local edit during the sheet writes is kept (compare-and-set) and pushed next cycle", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    let editDuringCycle: (() => void) | null = null;
    const port = intercept(
      sheets,
      () => undefined,
      (op) => {
        if (op === "batchUpdate" && editDuringCycle) {
          const f = editDuringCycle;
          editDuringCycle = null;
          f();
        }
      },
    );
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", port, clock);
    const c = cat(web, "Cafe");
    const t = txn(web, c.id, 1000);
    await web.runner.run();
    await android.runner.run();
    web.svc.transactions.update(t.id, { amount: 2000 });
    await web.runner.run();
    // android is about to pull amount 2000; the user edits the note meanwhile
    editDuringCycle = () => {
      android.svc.transactions.update(t.id, { note: "sửa lúc đang sync" });
    };
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, pulled: 0 });
    expect(android.logs.map((l) => l.event)).toContain("local_writes_skipped");
    const mine = dump(android.db).txns.find((x) => x.id === t.id);
    expect(mine).toMatchObject({ amount: 1000, note: "sửa lúc đang sync" });
    // the newer local edit wins LWW (whole record) and reaches web
    await android.runner.run();
    await web.runner.run();
    expect(dump(web.db).txns.find((x) => x.id === t.id)).toMatchObject({
      amount: 1000,
      note: "sửa lúc đang sync",
    });
    expectConverged(sheets, web, android);
  });
});

// ---------------------------------------------------------------------------

describe("compare-and-set: user writes landing mid-cycle win", () => {
  /** android's next cycle runs `edit` after its snapshot, before its writes. */
  function setup() {
    const sheets = createFakeSheets();
    const clock = makeClock();
    let pending: (() => void) | null = null;
    const port = intercept(
      sheets,
      () => undefined,
      (op) => {
        if (op === "batchUpdate" && pending) {
          const f = pending;
          pending = null;
          f();
        }
      },
    );
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", port, clock);
    return {
      sheets,
      web,
      android,
      midCycle: (f: () => void) => {
        pending = f;
      },
    };
  }

  it("a soft delete is not resurrected by the pull", async () => {
    const { sheets, web, android, midCycle } = setup();
    const c = cat(web, "Cafe");
    const t = txn(web, c.id, 1000);
    await web.runner.run();
    await android.runner.run();
    web.svc.transactions.update(t.id, { amount: 2000 });
    await web.runner.run();
    midCycle(() => android.svc.transactions.softDelete(t.id));
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, pulled: 0 });
    expect(android.logs.map((l) => l.event)).toContain("local_writes_skipped");
    expect(
      dump(android.db).txns.find((x) => x.id === t.id)?.deletedAt,
    ).not.toBeNull();
    await android.runner.run();
    await web.runner.run();
    expect(
      dump(web.db).txns.find((x) => x.id === t.id)?.deletedAt,
    ).not.toBeNull();
    expectConverged(sheets, web, android);
  });

  it("a category rename is kept over the pulled version", async () => {
    const { sheets, web, android, midCycle } = setup();
    const c = cat(web, "Cafe");
    const other = cat(web, "Ăn");
    await web.runner.run();
    await android.runner.run();
    web.svc.categories.update(c.id, { color: "#112233" });
    web.svc.categories.update(other.id, { name: "Ăn uống" }); // also pulled
    await web.runner.run();
    midCycle(() => android.svc.categories.update(c.id, { name: "Cà phê" }));
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, pulled: 1 }); // "Ăn uống" only
    const names = () =>
      Object.fromEntries(
        android.svc.categories.list().map((x) => [x.id, x.name]),
      );
    expect(names()).toEqual({ [c.id]: "Cà phê", [other.id]: "Ăn uống" });
    await android.runner.run();
    await web.runner.run();
    expect(
      Object.fromEntries(web.svc.categories.list().map((x) => [x.id, x.name])),
    ).toEqual({ [c.id]: "Cà phê", [other.id]: "Ăn uống" });
    expectConverged(sheets, web, android);
  });
});

describe("fault matrix: any single failure is safe and converges", () => {
  /**
   * Both devices synced, then diverged so that web's next cycle performs
   * EVERY call: ensureTabs (fresh runner) → batchGet → batchUpdate (row
   * updates + a merge fixup + a stale duplicate to blank) → append
   * categories → append transactions → append sync_log.
   */
  async function scenario() {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const cafe = cat(web, "Cafe");
    const pay = cat(web, "Lương", "income");
    const t1 = txn(web, cafe.id, 1000);
    const t2 = txn(web, cafe.id, 2000);
    const t3 = txn(web, pay.id, 3000);
    await web.runner.run();
    await android.runner.run();
    // android side (pushed first)
    android.svc.transactions.update(t2.id, { note: "android" });
    const dien = cat(android, "Điện");
    const t5 = txn(android, dien.id, 5000);
    android.svc.categories.update(cafe.id, { name: "Cà phê" });
    const sachA = cat(android, "Sách");
    const t6 = txn(android, sachA.id, 6000);
    await android.runner.run();
    // web side (offline meanwhile)
    web.svc.transactions.update(t1.id, { amount: 1111 });
    const xang = cat(web, "Xăng");
    const t4 = txn(web, xang.id, 4000);
    const sachW = cat(web, "sách");
    const t7 = txn(web, sachW.id, 7000);
    web.svc.transactions.softDelete(t3.id);
    // a stale duplicate of t2's OLD row at the bottom of the sheet
    await sheets.append(`${TAB_TRANSACTIONS}!A:L`, [
      [
        "",
        "",
        "",
        -2000,
        t2.id,
        cafe.id,
        t2.occurredAt,
        2000,
        t2.updatedAt,
        "",
        "web",
      ],
    ]);
    const ids = { t1, t2, t3, t4, t5, t6, t7, sachA, sachW };
    return { sheets, web, android, ids };
  }

  const OPS: FakeOp[] = [
    "ensureTabs",
    "batchGet",
    "batchUpdate",
    "append",
    "append",
    "append",
  ];
  const KINDS: InjectedErrorKind[] = [
    "NETWORK",
    "RATE_LIMIT",
    "SERVER",
    "AUTH",
  ];
  type Fault =
    | { kind: InjectedErrorKind; lost?: boolean }
    | { partial: number };
  const cases: { at: number; fault: Fault; label: string }[] = [];
  OPS.forEach((op, at) => {
    for (const kind of KINDS) {
      cases.push({ at, fault: { kind }, label: `${op}#${at} ${kind}` });
    }
    if (op === "batchUpdate" || op === "append") {
      cases.push({
        at,
        fault: { kind: "NETWORK", lost: true },
        label: `${op}#${at} lost response`,
      });
    }
  });
  cases.push({ at: 2, fault: { partial: 1 }, label: "batchUpdate partial 1" });
  cases.push({ at: 2, fault: { partial: 2 }, label: "batchUpdate partial 2" });

  it("baseline: the faulty cycle really makes every call", async () => {
    const s = await scenario();
    const web = restart(s.web);
    s.sheets.resetCalls();
    const r = await web.runner.run();
    expect(r.ok).toBe(true);
    expect(s.sheets.calls.map((c) => c.op)).toEqual(OPS);
    expect(s.sheets.calls[2]?.ranges.length).toBeGreaterThanOrEqual(3);
    expect(s.sheets.calls[5]?.ranges).toEqual([SYNC_LOG_RANGE]);
    expect(r.conflicts).toBeGreaterThanOrEqual(2); // duplicate id + name merge
  });

  it.each(cases)("$label", async ({ at, fault }) => {
    const s = await scenario();
    const port = intercept(s.sheets, (op, i) => {
      if (i !== at) return;
      if ("partial" in fault) {
        s.sheets.failAfterPartialWrite({ applyUpdates: fault.partial });
      } else {
        s.sheets.failNext({
          op,
          kind: fault.kind,
          ...(fault.lost ? { applyBeforeFail: true } : {}),
        });
      }
    });
    const web = restart(s.web, port);
    const before = dump(web.db);
    const r = await web.runner.run();
    if (at === 5) {
      // only the sync_log append failed: the cycle itself succeeded
      expect(r.ok).toBe(true);
      expect(web.logs.map((l) => l.event)).toContain("sync_log_failed");
    } else {
      expect(r.ok).toBe(false);
      // local untouched: every such failure happens before the local tx
      expect(dump(web.db)).toEqual(before);
    }

    // recovery: forced cycles (AUTH halts, backoff would delay)
    for (const d of [web, s.android, web, s.android]) {
      expect((await d.runner.run({ force: true })).ok).toBe(true);
    }
    expect(quiet(await web.runner.run({ force: true }))).toBe(true);
    expect(quiet(await s.android.runner.run({ force: true }))).toBe(true);
    expectConverged(s.sheets, web, s.android);

    // nothing lost
    const l = dump(web.db);
    const tx = (id: string) => l.txns.find((t) => t.id === id);
    const { ids } = s;
    expect(tx(ids.t1.id)?.amount).toBe(1111);
    expect(tx(ids.t2.id)?.note).toBe("android");
    expect(tx(ids.t3.id)?.deletedAt).not.toBeNull();
    expect(tx(ids.t4.id)?.amount).toBe(4000);
    expect(tx(ids.t5.id)?.amount).toBe(5000);
    expect(l.txns).toHaveLength(7);
    const live = l.cats.filter((c) => c.deletedAt === null);
    const sachName = ids.sachA.id < ids.sachW.id ? "Sách" : "sách";
    expect(live.map((c) => c.name).sort()).toEqual(
      ["Cà phê", "Lương", "Xăng", "Điện", sachName].sort(),
    );
    const sach = live.find((c) => c.name === sachName);
    expect(tx(ids.t6.id)?.categoryId).toBe(sach?.id);
    expect(tx(ids.t7.id)?.categoryId).toBe(sach?.id);
  });
});

// ---------------------------------------------------------------------------

describe("local apply failure", () => {
  it("rolls back atomically after the sheet writes; the next cycle pulls", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const c = cat(web, "Cafe");
    txn(web, c.id, 1000);
    await web.runner.run();
    await android.runner.run();
    const t = txn(web, c.id, 4242);
    web.svc.categories.update(c.id, { name: "Cà phê" });
    await web.runner.run();
    // android's DB rejects the pulled insert (disk error, bug, ...)
    android.db.run(
      sql.raw(
        "CREATE TRIGGER boom BEFORE INSERT ON transactions WHEN NEW.amount = 4242 BEGIN SELECT RAISE(ABORT, 'boom'); END",
      ),
    );
    android.svc.transactions.create({
      occurredAt: OCC,
      categoryId: c.id,
      amount: 7,
      note: null,
    });
    const withLocal = dump(android.db);
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: false, errorCode: "INTERNAL" });
    expect(r.error).toContain("boom");
    // nothing of the pull landed (the category rename rolled back too) ...
    expect(dump(android.db)).toEqual(withLocal);
    expect(getMeta(android.db, META_LAST_SYNC_STATUS)).toBe("error");
    // ... but the sheet already has android's new row (sheet first)
    expect(
      sheetRecords(sheets).txns.rows.some((x) => x.record.amount === 7),
    ).toBe(true);
    android.db.run(sql.raw("DROP TRIGGER boom"));
    expect((await android.runner.run({ force: true })).ok).toBe(true);
    await web.runner.run();
    expectConverged(sheets, web, android);
    expect(dump(android.db).txns.some((x) => x.id === t.id)).toBe(true);
  });
});

describe("review fixes", () => {
  it("appends never land in a gap: a concurrent update by row index stays correct", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const c = cat(web, "Cafe");
    const t1 = txn(web, c.id, 1000);
    const t2 = txn(web, c.id, 2000);
    const t3 = txn(web, c.id, 3000);
    await web.runner.run();
    let midCycle: (() => Promise<unknown>) | null = null;
    const port = intercept(
      sheets,
      () => undefined,
      async (op) => {
        if (op === "batchGet" && midCycle) {
          const f = midCycle;
          midCycle = null;
          await f();
        }
      },
    );
    const android = makeDev("android", port, clock);
    await android.runner.run();
    const row = (id: string) =>
      sheets.rows(TAB_TRANSACTIONS).findIndex((r) => r[4] === id) + 1;
    expect([row(t1.id), row(t2.id), row(t3.id)]).toEqual([2, 3, 4]);
    // the owner clears t2's row by hand: a gap at row 3
    for (const col of "ABCDEFGHIJKL") {
      sheets.editCell(TAB_TRANSACTIONS, `${col}3`, null);
    }
    const t4 = txn(web, c.id, 4000);
    android.svc.transactions.update(t3.id, { amount: 3333 }); // row 4 by index
    // android reads; web's whole cycle (re-append t2, append t4) runs before
    // android writes row 4
    midCycle = () => web.runner.run({ force: true });
    expect((await android.runner.run({ force: true })).ok).toBe(true);
    const s1 = sheetRecords(sheets).txns.rows;
    // nothing clobbered: every id present, t3 updated in place. (Both
    // devices saw t2 missing and re-appended it: a duplicate, blanked by
    // the next cycle; with an `A:L` append the gap would have shifted t3
    // down and android's row-4 update would have overwritten another id.)
    expect([...new Set(s1.map((r) => r.record.id))].sort()).toEqual(
      [t1.id, t2.id, t3.id, t4.id].sort(),
    );
    expect(row(t3.id)).toBe(4);
    expect(s1.find((r) => r.record.id === t3.id)?.record.amount).toBe(3333);
    expect(sheets.rows(TAB_TRANSACTIONS)[2]).toEqual([]); // gap untouched
    await web.runner.run({ force: true });
    await android.runner.run({ force: true });
    expectConverged(sheets, web, android);
  });

  it("a CAS-skipped rename does not roll back the cycle (name guard)", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    let midCycle: (() => void) | null = null;
    const port = intercept(
      sheets,
      () => undefined,
      (op) => {
        if (op === "batchUpdate" && midCycle) {
          const f = midCycle;
          midCycle = null;
          f();
        }
      },
    );
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", port, clock);
    const a = cat(web, "Cafe");
    const b = cat(web, "Tea");
    const other = cat(web, "Ăn");
    await web.runner.run();
    await android.runner.run();
    web.svc.categories.update(a.id, { name: "Coffee" });
    web.svc.categories.update(b.id, { name: "Cafe" });
    web.svc.categories.update(other.id, { color: "#123456" }); // unrelated pull
    await web.runner.run();
    // user edits A's icon while android is mid-cycle → A's rename is skipped
    midCycle = () => {
      android.svc.categories.update(a.id, { icon: "coffee" });
    };
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, pulled: 1 }); // only "Ăn" applied
    const skipped = android.logs.find(
      (l) => l.event === "local_writes_skipped",
    );
    expect(skipped?.details).toEqual(
      expect.arrayContaining([`categories:${a.id}`, `categories:${b.id}`]),
    );
    const byId = () =>
      new Map(
        android.svc.categories
          .list({ includeDeleted: true })
          .map((x) => [x.id, x]),
      );
    expect(byId().get(a.id)).toMatchObject({ name: "Cafe", icon: "coffee" });
    expect(byId().get(b.id)?.name).toBe("Tea");
    expect(byId().get(other.id)?.color).toBe("#123456");
    // next cycles converge (A's newer local edit wins LWW; B's "Cafe" then
    // collides with it and is merged/renamed by reconcile)
    for (const d of [android, web, android, web]) {
      expect((await d.runner.run({ force: true })).ok).toBe(true);
    }
    expectConverged(sheets, web, android);
    const live = android.svc.categories.list();
    expect(live.filter((x) => x.name.toLowerCase() === "cafe")).toHaveLength(1);
  });

  it("halt and backoff persist in meta across runner instances", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock(0);
    const r1 = makeDev("android", sheets, clock);
    cat(r1, "Cafe");
    const ok = await r1.runner.run();
    expect(ok.ok).toBe(true);
    // backoff survives a restart, including the position in the schedule
    sheets.failNext({ op: "batchGet", kind: "NETWORK" });
    const failedAt = clock.ms();
    await r1.runner.run();
    const r2 = restart(r1);
    expect(r2.runner.status()).toMatchObject({
      lastSyncAt: ok.startedAt,
      nextAllowedAt: new Date(failedAt + 60_000).toISOString(),
      blockedReason: null,
    });
    sheets.resetCalls();
    const skip = await r2.runner.run();
    expect(skip).toMatchObject({
      skipped: "backoff",
      errorCode: "SYNC_NETWORK",
    });
    expect(skip.error).toContain("không kết nối được");
    expect(sheets.calls).toHaveLength(0);
    clock.advance(60_000);
    sheets.failNext({ op: "ensureTabs", kind: "SERVER" });
    const second = clock.ms();
    await r2.runner.run();
    expect(restart(r1).runner.status().nextAllowedAt).toBe(
      new Date(second + 120_000).toISOString(),
    );
    // a halt survives a restart; only success clears it
    sheets.failNext({ op: "ensureTabs", kind: "AUTH" });
    const auth = await restart(r1).runner.run({ force: true });
    expect(auth.errorCode).toBe("SYNC_AUTH");
    const r3 = restart(r1);
    expect(r3.runner.status().blockedReason).toBe(auth.error);
    expect(r3.runner.status().nextAllowedAt).toBeNull();
    clock.advance(86_400_000);
    sheets.resetCalls();
    expect(await r3.runner.run()).toMatchObject({
      skipped: "halted",
      errorCode: "SYNC_AUTH",
    });
    expect(sheets.calls).toHaveLength(0);
    expect((await r3.runner.run({ force: true })).ok).toBe(true);
    const r4 = restart(r1);
    expect(r4.runner.status()).toMatchObject({
      blockedReason: null,
      nextAllowedAt: null,
    });
    expect((await r4.runner.run()).skipped).toBeUndefined();
    expect(getMeta(r4.db, META_LAST_SYNC_AT)).toBe(
      r4.runner.status().lastSyncAt,
    );
  });
});

describe("LocalDataService plug-in", () => {
  it("syncNow forces a cycle; getSyncStatus is the runner's status", async () => {
    const sheets = createFakeSheets();
    const db = openDb();
    const clock = makeClock(0);
    const runner = createSyncRunner({
      db,
      sheets,
      origin: "android",
      now: clock.now,
    });
    const svc = new LocalDataService(db, {
      origin: "android",
      now: clock.now,
      newId: nextId,
      syncRunner: runner,
    });
    await svc.createCategory({
      name: "Cafe",
      type: "expense",
      icon: null,
      color: null,
    });
    sheets.failNext({ op: "ensureTabs", kind: "NETWORK" });
    expect((await runner.run()).ok).toBe(false);
    expect((await runner.run()).skipped).toBe("backoff");
    const r = await svc.syncNow(); // manual: bypasses the backoff
    expect(r).toMatchObject({ ok: true, pushed: 1 });
    expect(await svc.getSyncStatus()).toEqual(runner.status());
  });
});
