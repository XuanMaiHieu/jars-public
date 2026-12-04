/**
 * Shared harness for the sync tests (runner + integration): in-memory
 * better-sqlite3 DBs with the real migrations, a deterministic clock and
 * ids, devices (DB + services + runner) and convergence assertions.
 *
 * Test-only (imports better-sqlite3; no vitest, per the depcruise rule): excluded from the production
 * tsconfig, typechecked by tsconfig.test.json, never imported by src code.
 */
import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { JarsDb } from "../../db";
import type { Origin, SyncResult } from "../../domain/types";
import type { SyncRunner } from "../../local-data-service";
import { createContext, createServices } from "../../services";
import type { FakeOp, FakeSheets } from "../../sheets/fake-sheets";
import type { SheetsPort } from "../../sheets/port";
import { TAB_CATEGORIES, TAB_TRANSACTIONS } from "../../sheets/specs";
import { type LwwSnapshot, readLocalSnapshot } from "../local-store";
import {
  decodeLwwTab,
  LWW_TABLE_KEYS,
  LWW_TABLES,
  type LwwPerKey,
  type LwwRecords,
  type LwwTableKey,
  mapLwwKeys,
} from "../lww-tables";
import {
  categoryContentEqual,
  type SyncPlan,
  transactionContentEqual,
} from "../reconcile";
import {
  type DecodedTab,
  decodeCategoryTab,
  decodeTransactionTab,
} from "../row-codec";
import { createSyncRunner, type SyncRunnerLog } from "../runner";

export function openDb(): JarsDb {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  return d;
}

export const uid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export interface Clock {
  now: () => string;
  advance: (ms: number) => void;
  ms: () => number;
}

/** `autoMs` > 0: every read ticks (strictly increasing LWW timestamps). */
export function makeClock(autoMs = 1000): Clock {
  let t = Date.UTC(2026, 10, 14, 1, 0, 0);
  return {
    now: () => {
      t += autoMs;
      return new Date(t).toISOString();
    },
    advance: (ms) => {
      t += ms;
    },
    ms: () => t,
  };
}

let idSeq = 0;
export const nextId = (): string => uid(++idSeq);

export interface Dev {
  name: Origin;
  db: JarsDb;
  svc: ReturnType<typeof createServices>;
  runner: SyncRunner;
  logs: SyncRunnerLog[];
  sheets: SheetsPort;
  clock: Clock;
  /** Plan of the latest cycle that reached reconcile. */
  lastPlan: SyncPlan | null;
}

export interface DevOptions {
  db?: JarsDb;
  deviceId?: string;
}

export function makeDev(
  name: Origin,
  sheets: SheetsPort,
  clock: Clock,
  opts: DevOptions = {},
): Dev {
  const db = opts.db ?? openDb();
  const logs: SyncRunnerLog[] = [];
  const dev: Dev = {
    name,
    db,
    svc: createServices(
      db,
      createContext(name, { now: clock.now, newId: nextId }),
    ),
    runner: createSyncRunner({
      db,
      sheets,
      origin: name,
      now: clock.now,
      newId: nextId,
      onLog: (l) => logs.push(l),
      onPlan: (p) => {
        dev.lastPlan = p;
      },
      ...(opts.deviceId === undefined ? {} : { deviceId: opts.deviceId }),
    }),
    logs,
    sheets,
    clock,
    lastPlan: null,
  };
  return dev;
}

/** Same DB, new runner (a process restart). */
export function restart(d: Dev, sheets: SheetsPort = d.sheets): Dev {
  return makeDev(d.name, sheets, d.clock, { db: d.db });
}

export const OCC = "2026-11-14T08:56:00+07:00";

export function cat(
  d: Dev,
  name: string,
  type: "income" | "expense" = "expense",
) {
  return d.svc.categories.create({ name, type });
}
export function txn(d: Dev, categoryId: string, amount: number, note?: string) {
  return d.svc.transactions.create({
    occurredAt: OCC,
    categoryId,
    amount,
    note: note ?? null,
  });
}

export function dump(db: JarsDb) {
  const s = readLocalSnapshot(db);
  const byId = <T extends { id: string }>(a: T[]) =>
    [...a].sort((x, y) => (x.id < y.id ? -1 : 1));
  return {
    cats: byId(s.categories),
    txns: byId(s.transactions),
    cps: byId(s.checkpoints),
    loans: byId(s.loans),
    loanEntries: byId(s.loanEntries),
    jars: byId(s.jars),
    jarCategories: byId(s.jarCategories),
    jarEntries: byId(s.jarEntries),
    incomeRules: byId(s.incomeRules),
    jarOverrides: byId(s.jarOverrides),
    investments: byId(s.investments),
    investmentEntries: byId(s.investmentEntries),
    assetPrices: byId(s.assetPrices),
    jarBills: byId(s.jarBills),
    jarBillMarks: byId(s.jarBillMarks),
    goalCycleMarks: byId(s.goalCycleMarks),
  };
}

/** Decoded rows of every plain LWW tab (a missing tab = no rows). */
export type LwwSheetRecords = LwwPerKey<"decoded">;

function lwwSheet<K extends LwwTableKey>(
  sheets: FakeSheets,
  key: K,
): DecodedTab<LwwRecords[K]> {
  const title = LWW_TABLES[key].tab.title;
  // tab may not exist yet in hand-built fake sheets
  const rows = sheets.tabTitles().includes(title)
    ? sheets.rows(title).slice(1)
    : [];
  return decodeLwwTab(key, rows);
}

export function lwwSheetRecords(sheets: FakeSheets): LwwSheetRecords {
  return mapLwwKeys("decoded", (k) => lwwSheet(sheets, k));
}

export function sheetRecords(sheets: FakeSheets) {
  const rows = (tab: string) => sheets.rows(tab).slice(1);
  return {
    cats: decodeCategoryTab(rows(TAB_CATEGORIES)),
    txns: decodeTransactionTab(rows(TAB_TRANSACTIONS)),
    cps: lwwSheet(sheets, "checkpoints"),
  };
}

export function idCounts(
  rs: { record: { id: string } }[],
): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rs) m.set(r.record.id, (m.get(r.record.id) ?? 0) + 1);
  return m;
}

/** Throws with a readable message (no vitest import: depcruise rule). */
function check(ok: boolean, what: string, detail?: unknown): void {
  if (!ok) {
    throw new Error(
      `not converged: ${what}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`,
    );
  }
}

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** Every device == sheet, and every id is on the sheet exactly once. */
export function expectConverged(
  sheets: FakeSheets,
  ...devs: { name: string; db: JarsDb }[]
): void {
  const s = sheetRecords(sheets);
  const lww = lwwSheetRecords(sheets);
  const malformed = [
    ...s.cats.malformed,
    ...s.txns.malformed,
    ...LWW_TABLE_KEYS.flatMap((k) => lww[k].malformed),
  ];
  check(malformed.length === 0, "malformed sheet rows", malformed);
  for (const [id, n] of [
    ...idCounts(s.cats.rows),
    ...idCounts(s.txns.rows),
    ...LWW_TABLE_KEYS.flatMap((k) => [...idCounts(lww[k].rows)]),
  ]) {
    check(n === 1, `sheet copies of ${id} = ${n}`);
  }
  const sheetCats = new Map(s.cats.rows.map((r) => [r.record.id, r.record]));
  const sheetTxns = new Map(s.txns.rows.map((r) => [r.record.id, r.record]));
  for (const d of devs) {
    const l = dump(d.db);
    const catIds = l.cats.map((c) => c.id).sort();
    const txnIds = l.txns.map((t) => t.id).sort();
    check(sameList(catIds, [...sheetCats.keys()].sort()), `${d.name} cat ids`, {
      local: catIds,
      sheet: [...sheetCats.keys()].sort(),
    });
    check(sameList(txnIds, [...sheetTxns.keys()].sort()), `${d.name} txn ids`, {
      local: txnIds,
      sheet: [...sheetTxns.keys()].sort(),
    });
    for (const c of l.cats) {
      const r = sheetCats.get(c.id);
      check(r !== undefined && categoryContentEqual(c, r), `${d.name} cat`, {
        local: c,
        sheet: r,
      });
    }
    for (const t of l.txns) {
      const r = sheetTxns.get(t.id);
      check(r !== undefined && transactionContentEqual(t, r), `${d.name} txn`, {
        local: t,
        sheet: r,
      });
    }
    const snap = readLocalSnapshot(d.db);
    for (const k of LWW_TABLE_KEYS) checkLww(d.name, k, snap, lww);
  }
}

function checkLww<K extends LwwTableKey>(
  dev: string,
  key: K,
  snap: LwwSnapshot,
  lww: LwwSheetRecords,
): void {
  const local: LwwRecords[K][] = snap[key];
  const decoded: DecodedTab<LwwRecords[K]> = lww[key];
  const sheet = new Map(decoded.rows.map((r) => [r.record.id, r.record]));
  const ids = local.map((c) => c.id).sort();
  check(sameList(ids, [...sheet.keys()].sort()), `${dev} ${key} ids`, {
    local: ids,
    sheet: [...sheet.keys()].sort(),
  });
  for (const c of local) {
    const r = sheet.get(c.id);
    check(
      r !== undefined && LWW_TABLES[key].contentEqual(c, r),
      `${dev} ${key}`,
      { local: c, sheet: r },
    );
  }
}

/** The local apply transaction fails ("boom") from now on (meta upsert). */
export function failLocalApply(db: JarsDb) {
  for (const ev of ["INSERT", "UPDATE"]) {
    db.run(
      sql.raw(
        `CREATE TRIGGER boom_${ev} BEFORE ${ev} ON meta WHEN NEW.key = 'last_sync_at' BEGIN SELECT RAISE(ABORT, 'boom'); END`,
      ),
    );
  }
}

export const quiet = (r: SyncResult) =>
  r.ok && r.pulled === 0 && r.pushed === 0 && r.conflicts === 0;

/** Wraps a port; `before(op, index)` runs before each call is forwarded. */
export type Hook = (
  op: FakeOp,
  index: number,
  args: readonly unknown[],
) => void | Promise<void>;

export function intercept(
  inner: SheetsPort,
  before: Hook,
  after?: Hook,
): SheetsPort {
  let i = 0;
  const wrap =
    <A extends unknown[], R>(op: FakeOp, fn: (...a: A) => Promise<R>) =>
    async (...a: A): Promise<R> => {
      const k = i++;
      await before(op, k, a);
      const r = await fn(...a);
      await after?.(op, k, a);
      return r;
    };
  return {
    ensureTabs: wrap("ensureTabs", (s) => inner.ensureTabs(s)),
    batchGet: wrap("batchGet", (r) => inner.batchGet(r)),
    batchUpdate: wrap("batchUpdate", (d) => inner.batchUpdate(d)),
    append: wrap("append", (r: string, rows) => inner.append(r, rows)),
  };
}
