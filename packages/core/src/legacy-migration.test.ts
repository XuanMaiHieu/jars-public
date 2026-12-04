import * as schema from "@jars/db";
import { balanceCheckpoints, categories, transactions } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { v5 as uuidv5 } from "uuid";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "./db";
import type { SyncResult } from "./domain/types";
import {
  CHECKPOINT_MIGRATION_NAMESPACE,
  LEGACY_THANG_CU_CATEGORY_ID,
  META_MIGRATION_THANG_CU,
  migratedCheckpointId,
  migrateLegacyThangCu,
  withLegacyMigration,
} from "./legacy-migration";
import type { SyncRunner } from "./local-data-service";
import { createServices } from "./services";
import { getMeta } from "./sync/local-store";
import { checkpointContentEqual, reconcile } from "./sync/reconcile";

const NOW = "2026-11-16T05:00:00.000Z";
const LATER = "2026-11-16T06:00:00.000Z";
const uid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** Real prod row: 01/11/2026 00:00, 134.137.924 (PRD-02 §1). */
const LEGACY_TX_ID = uid(500);

function openDb(): JarsDb {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  return d;
}

function seed(db: JarsDb) {
  db.insert(categories)
    .values([
      {
        id: LEGACY_THANG_CU_CATEGORY_ID,
        name: "Tháng cũ",
        type: "income",
        updatedAt: "2026-11-15T00:00:00.000Z",
        origin: "import",
      },
      {
        id: uid(1),
        name: "Lương IT",
        type: "income",
        updatedAt: "2026-11-15T00:00:00.000Z",
        origin: "import",
      },
      {
        id: uid(2),
        name: "Ăn uống",
        type: "expense",
        updatedAt: "2026-11-15T00:00:00.000Z",
        origin: "import",
      },
    ])
    .run();
  db.insert(transactions)
    .values([
      {
        id: LEGACY_TX_ID,
        occurredAt: "2026-11-01T00:00:00+07:00",
        categoryId: LEGACY_THANG_CU_CATEGORY_ID,
        amount: 134_137_924,
        note: null,
        updatedAt: "2026-11-01T01:00:00.000Z",
        origin: "web",
      },
      {
        // an old "Tháng cũ" row the owner already deleted by hand
        id: uid(501),
        occurredAt: "2026-10-01T00:00:00+07:00",
        categoryId: LEGACY_THANG_CU_CATEGORY_ID,
        amount: 120_000_000,
        updatedAt: "2026-11-01T01:05:00.000Z",
        deletedAt: "2026-11-01T01:05:00.000Z",
        origin: "web",
      },
      {
        // the 05/08 salary, already moved to "Lương IT" (PRD-02 §1)
        id: uid(502),
        occurredAt: "2026-08-05T00:00:00+07:00",
        categoryId: uid(1),
        amount: 13_083_000,
        updatedAt: "2026-11-16T01:00:00.000Z",
        origin: "web",
      },
      {
        id: uid(503),
        occurredAt: "2026-11-10T12:00:00+07:00",
        categoryId: uid(2),
        amount: 8_889_667,
        updatedAt: "2026-11-15T00:00:00.000Z",
        origin: "web",
      },
      {
        id: uid(504),
        occurredAt: "2026-11-05T09:00:00+07:00",
        categoryId: uid(1),
        amount: 13_083_000,
        updatedAt: "2026-11-15T00:00:00.000Z",
        origin: "web",
      },
    ])
    .run();
}

let db: JarsDb;
beforeEach(() => {
  db = openDb();
});

const run = (d: JarsDb = db, origin: "web" | "android" = "web", now = NOW) =>
  migrateLegacyThangCu(d, { origin, now: () => now });
const cps = (d: JarsDb = db) => d.select().from(balanceCheckpoints).all();
const txn = (id: string, d: JarsDb = db) =>
  d.select().from(transactions).where(eq(transactions.id, id)).get();
const cat = (id: string, d: JarsDb = db) =>
  d.select().from(categories).where(eq(categories.id, id)).get();

describe("migrateLegacyThangCu (PRD-02 §2.2)", () => {
  it("prod data → exactly one checkpoint 01/11/2026 00:00 · 134.137.924", () => {
    seed(db);
    expect(run()).toEqual({
      ran: true,
      checkpointsCreated: 1,
      transactionsDeleted: 1,
      categoriesDeleted: 1,
    });
    expect(cps()).toEqual([
      {
        id: uuidv5(
          `checkpoint:${LEGACY_TX_ID}`,
          CHECKPOINT_MIGRATION_NAMESPACE,
        ),
        at: "2026-11-01T00:00:00+07:00",
        amount: 134_137_924,
        note: null,
        updatedAt: "2026-11-01T01:00:00.001Z", // source + 1 ms (deterministic)
        deletedAt: null,
        origin: "web", // the source transaction's origin
      },
    ]);
    expect(txn(LEGACY_TX_ID)).toMatchObject({
      deletedAt: NOW,
      updatedAt: NOW,
      origin: "web",
    });
    expect(cat(LEGACY_THANG_CU_CATEGORY_ID)).toMatchObject({
      deletedAt: NOW,
      updatedAt: NOW,
    });
    // untouched: other rows, the already-deleted legacy row
    expect(txn(uid(501))?.updatedAt).toBe("2026-11-01T01:05:00.000Z");
    expect(txn(uid(502))?.deletedAt).toBeNull();
    expect(getMeta(db, META_MIGRATION_THANG_CU)).toBe(NOW);

    // the balance chain now starts there; Thu nhập holds real income only
    const svc = createServices(db, {
      origin: "web",
      now: () => NOW,
      newId: () => uid(999),
    });
    expect(svc.checkpoints.balance().balance).toBe(138_331_257);
    expect(svc.transactions.monthSummary("2026-11").income).toBe(13_083_000);
    expect(svc.checkpoints.monthBalances("2026-11")).toMatchObject({
      opening: null, // first checkpoint ever: shown via startCheckpoint
      startCheckpoint: { at: "2026-11-01T00:00:00+07:00", amount: 134_137_924 },
    });
    expect(svc.checkpoints.monthBalances("2026-12").opening).toBe(138_331_257);
    expect(svc.categories.list().map((c) => c.name)).not.toContain("Tháng cũ");
  });

  it("running twice creates nothing more (case 11)", () => {
    seed(db);
    run();
    const before = { cps: cps(), tx: txn(LEGACY_TX_ID) };
    expect(run(db, "web", LATER)).toEqual({
      ran: false,
      checkpointsCreated: 0,
      transactionsDeleted: 0,
      categoriesDeleted: 0,
    });
    expect(cps()).toEqual(before.cps);
    expect(txn(LEGACY_TX_ID)).toEqual(before.tx);
  });

  it("web and Android migrating their own copies produce the same checkpoint (case 11)", () => {
    const web = openDb();
    const android = openDb();
    seed(web);
    seed(android);
    run(web, "web", NOW);
    run(android, "android", LATER);
    const [w] = cps(web);
    const [a] = cps(android);
    expect(w && a && checkpointContentEqual(w, a)).toBe(true);
    // reconcile: the checkpoint is equal on both sides → no write, no conflict
    const plan = reconcile(
      {
        local: { categories: [], transactions: [], checkpoints: cps(android) },
        remote: {
          categories: [],
          transactions: [],
          checkpoints: cps(web).map((record, i) => ({
            rowIndex: i + 2,
            record,
          })),
        },
      },
      { now: LATER },
    );
    expect(plan.checkpoints).toEqual({
      pushAppend: [],
      pushUpdate: [],
      pullInsert: [],
      pullUpdate: [],
    });
    expect(plan.conflicts).toEqual([]);
  });

  it("a later user edit of the checkpoint beats a late migration elsewhere", () => {
    const web = openDb();
    const android = openDb();
    seed(web);
    seed(android);
    run(web);
    const id = migratedCheckpointId(LEGACY_TX_ID);
    createServices(web, {
      origin: "web",
      now: () => LATER,
      newId: () => uid(999),
    }).checkpoints.update(id, { amount: 134_000_000 });
    run(android, "android", "2026-11-20T00:00:00.000Z"); // stale DB, migrates later
    const plan = reconcile(
      {
        local: { categories: [], transactions: [], checkpoints: cps(android) },
        remote: {
          categories: [],
          transactions: [],
          checkpoints: cps(web).map((record) => ({ rowIndex: 2, record })),
        },
      },
      { now: "2026-11-20T00:00:01.000Z" },
    );
    expect(plan.checkpoints.pullUpdate.map((c) => c.amount)).toEqual([
      134_000_000,
    ]);
    expect(plan.checkpoints.pushUpdate).toEqual([]);
  });

  it("matches ONLY the fixed id: a hand-made income 'Tháng cũ' with another id is never touched", () => {
    db.insert(categories)
      .values({
        id: uid(10),
        name: "Tháng cũ",
        type: "income",
        updatedAt: NOW,
        origin: "web",
      })
      .run();
    db.insert(transactions)
      .values({
        id: uid(20),
        occurredAt: "2026-09-01T00:00:00+07:00",
        categoryId: uid(10),
        amount: 5,
        updatedAt: NOW,
        origin: "android",
      })
      .run();
    expect(run(db, "web", LATER)).toEqual({
      ran: true,
      checkpointsCreated: 0,
      transactionsDeleted: 0,
      categoriesDeleted: 0,
    });
    expect(cat(uid(10))?.deletedAt).toBeNull();
    expect(txn(uid(20))?.deletedAt).toBeNull();
    expect(cps()).toEqual([]);
  });

  it("tombstones beat the source row even when the clock is behind it", () => {
    seed(db);
    const behind = "2026-10-01T00:00:00.000Z"; // < tx / category updated_at
    run(db, "web", behind);
    expect(txn(LEGACY_TX_ID)?.deletedAt).toBe("2026-11-01T01:00:00.001Z");
    expect(cat(LEGACY_THANG_CU_CATEGORY_ID)?.deletedAt).toBe(
      "2026-11-15T00:00:00.001Z",
    );
  });

  it("an empty DB is not flagged (waits for its first data), a non-empty one is", () => {
    expect(run().ran).toBe(false);
    expect(getMeta(db, META_MIGRATION_THANG_CU)).toBeNull();
    seed(db);
    expect(run().checkpointsCreated).toBe(1);
  });

  it("once flagged, a 'Tháng cũ' category the user creates later is never touched", () => {
    db.insert(categories)
      .values({
        id: uid(1),
        name: "Cafe",
        type: "expense",
        updatedAt: NOW,
        origin: "web",
      })
      .run();
    expect(run()).toMatchObject({ ran: true, checkpointsCreated: 0 });
    const svc = createServices(db, {
      origin: "web",
      now: () => LATER,
      newId: () => uid(77),
    });
    const c = svc.categories.create({ name: "Tháng cũ", type: "income" });
    expect(run(db, "web", LATER).ran).toBe(false);
    expect(cat(c.id)?.deletedAt).toBeNull();
    expect(cps()).toEqual([]);
  });

  it("never overwrites a checkpoint that already exists with that id", () => {
    seed(db);
    const id = migratedCheckpointId(LEGACY_TX_ID);
    db.insert(balanceCheckpoints)
      .values({
        id,
        at: "2026-11-01T00:00:00+07:00",
        amount: 1,
        updatedAt: LATER,
        origin: "android",
      })
      .run();
    expect(run()).toMatchObject({
      checkpointsCreated: 0,
      transactionsDeleted: 1,
    });
    expect(cps()).toMatchObject([{ id, amount: 1, origin: "android" }]);
  });

  it("legacy category id is the importer's uuidv5 of 'Tháng cũ'", () => {
    // tools/src/import/legacy-import.ts IMPORT_NAMESPACE + `category:<name key>`
    expect(
      uuidv5("category:tháng cũ", "6f1c2b8e-3a47-4d5e-9b0c-7e2a41d8c5f3"),
    ).toBe(LEGACY_THANG_CU_CATEGORY_ID);
  });
});

describe("withLegacyMigration (after sync pulls)", () => {
  const ok = (pulled: number): SyncResult => ({
    ok: true,
    startedAt: NOW,
    pulled,
    pushed: 0,
    conflicts: 0,
    durationMs: 1,
    errorCode: null,
    error: null,
  });
  function fakeRunner(results: SyncResult[], onRun?: () => void): SyncRunner {
    return {
      run: async () => {
        onRun?.();
        const r = results.shift();
        if (r === undefined) throw new Error("no more results");
        return r;
      },
      status: () => ({
        configured: true,
        running: false,
        lastSyncAt: null,
        lastResult: null,
        recentLogs: [],
      }),
    };
  }

  it("empty DB: migrates after the first cycle that pulled the legacy data, then stops", async () => {
    let pulls = 0;
    const migrated: unknown[] = [];
    const runner = withLegacyMigration(
      fakeRunner([ok(0), ok(5), ok(3)], () => {
        // the 2nd cycle "pulls" the v1 data into the empty DB
        pulls += 1;
        if (pulls === 2) seed(db);
      }),
      db,
      {
        origin: "android",
        now: () => NOW,
        onMigrated: (r) => migrated.push(r),
      },
    );
    expect(run(db, "android").ran).toBe(false); // startup: empty, not flagged

    expect((await runner.run()).pulled).toBe(0);
    expect(getMeta(db, META_MIGRATION_THANG_CU)).toBeNull();

    expect((await runner.run()).pulled).toBe(5);
    expect(cps().map((c) => c.id)).toEqual([
      migratedCheckpointId(LEGACY_TX_ID),
    ]);
    expect(getMeta(db, META_MIGRATION_THANG_CU)).toBe(NOW);
    expect(migrated).toHaveLength(1);

    // flagged: a later pull with a re-created legacy-looking row is ignored
    db.update(categories)
      .set({ deletedAt: null })
      .where(eq(categories.id, LEGACY_THANG_CU_CATEGORY_ID))
      .run();
    await runner.run();
    expect(cat(LEGACY_THANG_CU_CATEGORY_ID)?.deletedAt).toBeNull();
    expect(migrated).toHaveLength(1);
  });

  it("does nothing on failed / skipped cycles; a migration error never fails the result", async () => {
    seed(db);
    const errors: unknown[] = [];
    const failed: SyncResult = {
      ...ok(4),
      ok: false,
      errorCode: "SYNC_NETWORK",
    };
    const skipped: SyncResult = { ...ok(4), skipped: "backoff" };
    const runner = withLegacyMigration(
      fakeRunner([failed, skipped, ok(1)]),
      db,
      {
        origin: "web",
        now: () => "not-an-instant", // makes the migration throw
        onError: (e) => errors.push(e),
      },
    );
    expect(await runner.run()).toEqual(failed);
    expect(await runner.run()).toEqual(skipped);
    expect(errors).toEqual([]);
    expect(await runner.run()).toEqual(ok(1));
    expect(errors).toHaveLength(1);
    expect(cps()).toEqual([]); // rolled back
    expect(getMeta(db, META_MIGRATION_THANG_CU)).toBeNull();
  });
});
