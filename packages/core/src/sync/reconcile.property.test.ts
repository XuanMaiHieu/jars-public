/**
 * Property-style test: random local/remote states (fixed seeds) → apply the
 * plan to both sides with a tiny in-memory model → both sides identical,
 * DB invariants hold, and a second reconcile is a no-op. Covers all three
 * synced tables (categories, transactions, balance_checkpoints).
 */
import { describe, expect, it } from "vitest";
import { categoryNameKey } from "../domain/category-name";
import { compareInstants } from "./instant";
import {
  type CategoryRecord,
  type CheckpointRecord,
  categoryContentEqual,
  checkpointContentEqual,
  isEmptyPlan,
  type MalformedRemoteRow,
  orderedLocalWrites,
  type ReconcileInput,
  type RemoteRow,
  reconcile,
  type SyncPlan,
  type SyncTable,
  type TransactionRecord,
  transactionContentEqual,
} from "./reconcile";

// mulberry32
function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (p: number) => next() < p,
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(xs: readonly T[]): T => {
      const v = xs[Math.floor(next() * xs.length)];
      if (v === undefined) throw new Error("empty pick");
      return v;
    },
  };
}
type Rng = ReturnType<typeof rng>;

const uid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CAT_IDS = [1, 2, 3, 4, 5].map(uid);
const TXN_IDS = [101, 102, 103, 104, 105, 106, 107, 108].map(uid);
const CP_IDS = [201, 202, 203, 204].map(uid);
const NAMES = ["Cafe", "cafe", "Ăn", "Ăn".normalize("NFD"), "Lương", "Xăng"];
// Few distinct instants (ties!) in mixed offset formats.
const STAMPS = [
  "2026-11-14T01:00:00.000Z",
  "2026-11-14T08:00:00+07:00", // == previous instant
  "2026-11-14T01:00:01.000Z",
  "2026-11-14T08:00:02.000+07:00",
  "2026-11-14T01:00:03Z",
];

function genCat(r: Rng, id: string): CategoryRecord {
  const u = r.pick(STAMPS);
  return {
    id,
    name: r.pick(NAMES),
    type: r.chance(0.8) ? "expense" : "income",
    icon: null,
    color: null,
    sortOrder: r.int(2),
    updatedAt: u,
    deletedAt: r.chance(0.25) ? u : null,
    origin: r.chance(0.5) ? "web" : "android",
  };
}

function genTxn(
  r: Rng,
  id: string,
  catIds: readonly string[],
): TransactionRecord {
  const u = r.pick(STAMPS);
  return {
    id,
    occurredAt: "2026-11-14T08:56:00+07:00",
    categoryId: r.pick(catIds),
    amount: 1000 * (1 + r.int(3)),
    note: r.chance(0.5) ? null : "x",
    updatedAt: u,
    deletedAt: r.chance(0.2) ? u : null,
    origin: "web",
  };
}

function genCp(r: Rng, id: string): CheckpointRecord {
  const u = r.pick(STAMPS);
  return {
    id,
    at: r.pick(["2026-11-01T00:00:00+07:00", "2026-10-31T17:00:00Z"]),
    amount: r.pick([0, -5000, 134_137_924, 1000 * r.int(5)]),
    note: r.chance(0.5) ? null : "x",
    updatedAt: u,
    deletedAt: r.chance(0.25) ? u : null,
    origin: r.chance(0.5) ? "web" : "android",
  };
}

type SheetRow<T> = { ok: true; record: T } | { ok: false; id: string | null };
interface World {
  local: {
    categories: CategoryRecord[];
    transactions: TransactionRecord[];
    checkpoints: CheckpointRecord[];
  };
  sheet: {
    categories: SheetRow<CategoryRecord>[];
    transactions: SheetRow<TransactionRecord>[];
    checkpoints: SheetRow<CheckpointRecord>[];
  };
}

function genWorld(r: Rng): World {
  // local: FK + exact live-name uniqueness (DB constraints)
  const localCats: CategoryRecord[] = [];
  for (const id of CAT_IDS) {
    if (!r.chance(0.6)) continue;
    const c = genCat(r, id);
    if (
      c.deletedAt === null &&
      localCats.some((o) => o.deletedAt === null && o.name === c.name)
    ) {
      c.deletedAt = c.updatedAt;
    }
    localCats.push(c);
  }
  const localTxns: TransactionRecord[] = [];
  if (localCats.length > 0) {
    for (const id of TXN_IDS) {
      if (r.chance(0.5)) {
        localTxns.push(
          genTxn(
            r,
            id,
            localCats.map((c) => c.id),
          ),
        );
      }
    }
  }
  // remote: anything goes (duplicates, missing categories, malformed rows)
  const sheetCats: SheetRow<CategoryRecord>[] = [];
  for (const id of CAT_IDS) {
    const n = r.chance(0.6) ? (r.chance(0.15) ? 2 : 1) : 0;
    for (let i = 0; i < n; i++)
      sheetCats.push({ ok: true, record: genCat(r, id) });
    if (r.chance(0.08)) sheetCats.push({ ok: false, id });
  }
  const sheetTxns: SheetRow<TransactionRecord>[] = [];
  const catPool = [...CAT_IDS, uid(99) /* never exists */];
  for (const id of TXN_IDS) {
    const n = r.chance(0.6) ? (r.chance(0.15) ? 2 : 1) : 0;
    for (let i = 0; i < n; i++) {
      sheetTxns.push({ ok: true, record: genTxn(r, id, catPool) });
    }
    if (r.chance(0.08)) sheetTxns.push({ ok: false, id });
  }
  if (r.chance(0.2)) sheetTxns.push({ ok: false, id: null });
  // checkpoints: no constraints besides the PK, duplicates / malformed on sheet
  const localCps: CheckpointRecord[] = [];
  const sheetCps: SheetRow<CheckpointRecord>[] = [];
  for (const id of CP_IDS) {
    if (r.chance(0.5)) localCps.push(genCp(r, id));
    const n = r.chance(0.6) ? (r.chance(0.15) ? 2 : 1) : 0;
    for (let i = 0; i < n; i++)
      sheetCps.push({ ok: true, record: genCp(r, id) });
    if (r.chance(0.08)) sheetCps.push({ ok: false, id });
  }
  return {
    local: {
      categories: localCats,
      transactions: localTxns,
      checkpoints: localCps,
    },
    sheet: {
      categories: sheetCats,
      transactions: sheetTxns,
      checkpoints: sheetCps,
    },
  };
}

function toInput(w: World): ReconcileInput {
  const malformed: MalformedRemoteRow[] = [];
  const rows = <T>(table: SyncTable, sheet: SheetRow<T>[]): RemoteRow<T>[] => {
    const out: RemoteRow<T>[] = [];
    sheet.forEach((s, i) => {
      const rowIndex = i + 2;
      if (s.ok) out.push({ rowIndex, record: s.record });
      else malformed.push({ table, rowIndex, id: s.id, error: "bad" });
    });
    return out;
  };
  return {
    local: w.local,
    remote: {
      categories: rows("categories", w.sheet.categories),
      transactions: rows("transactions", w.sheet.transactions),
      checkpoints: rows("balance_checkpoints", w.sheet.checkpoints),
      malformed,
    },
  };
}

function applyPlan(w: World, plan: SyncPlan): World {
  // local
  const cats = new Map(w.local.categories.map((c) => [c.id, c]));
  const txns = new Map(w.local.transactions.map((t) => [t.id, t]));
  const cps = new Map(w.local.checkpoints.map((c) => [c.id, c]));
  for (const write of orderedLocalWrites(plan)) {
    const map: Map<string, unknown> =
      write.table === "categories"
        ? cats
        : write.table === "transactions"
          ? txns
          : cps;
    const exists = map.has(write.record.id);
    expect(exists, `${write.op} ${write.record.id}`).toBe(
      write.op === "update",
    );
    if (write.table === "categories") cats.set(write.record.id, write.record);
    else if (write.table === "transactions") {
      txns.set(write.record.id, write.record);
    } else if (write.table === "balance_checkpoints") {
      cps.set(write.record.id, write.record);
    }
  }
  // sheet
  const push = <T>(
    sheet: SheetRow<T>[],
    p:
      | SyncPlan["categories"]
      | SyncPlan["transactions"]
      | SyncPlan["checkpoints"],
  ) => {
    const next = [...sheet];
    for (const u of p.pushUpdate) {
      const i = u.rowIndex - 2;
      expect(next[i], `row ${u.rowIndex}`).toBeDefined();
      next[i] = { ok: true, record: u.record as T };
    }
    for (const a of p.pushAppend) next.push({ ok: true, record: a as T });
    return next;
  };
  return {
    local: {
      categories: [...cats.values()],
      transactions: [...txns.values()],
      checkpoints: [...cps.values()],
    },
    sheet: {
      categories: push(w.sheet.categories, plan.categories),
      transactions: push(w.sheet.transactions, plan.transactions),
      checkpoints: push(w.sheet.checkpoints, plan.checkpoints),
    },
  };
}

/** Remote view by id with reconcile's dedupe rule. */
function remoteView<T extends { id: string; updatedAt: string }>(
  sheet: SheetRow<T>[],
): Map<string, T> {
  const out = new Map<string, T>();
  for (const s of sheet) {
    if (!s.ok) continue;
    const prev = out.get(s.record.id);
    if (
      prev === undefined ||
      compareInstants(s.record.updatedAt, prev.updatedAt) > 0
    ) {
      out.set(s.record.id, s.record);
    }
  }
  return out;
}

const NOW1 = "2026-11-15T00:00:00.000Z";
const NOW2 = "2026-11-15T00:01:00.000Z";
const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

describe("reconcile property: applying the plan converges both sides", () => {
  it.each(SEEDS)("seed %i", (seed) => {
    const before = genWorld(rng(seed));
    const plan = reconcile(toInput(before), { now: NOW1 });
    const after = applyPlan(before, plan);

    const skipped = new Set(
      plan.conflicts
        .filter((c) => c.reason === "MISSING_CATEGORY")
        .map((c) => c.id),
    );

    // 1. identical state for every id (except skipped transactions)
    const rc = remoteView(after.sheet.categories);
    const lc = new Map(after.local.categories.map((c) => [c.id, c]));
    expect([...rc.keys()].sort()).toEqual([...lc.keys()].sort());
    for (const [id, c] of lc) {
      const r = rc.get(id);
      expect(r && categoryContentEqual(c, r), `category ${id}`).toBe(true);
    }
    const rt = remoteView(after.sheet.transactions);
    const lt = new Map(after.local.transactions.map((t) => [t.id, t]));
    for (const id of new Set([...rt.keys(), ...lt.keys()])) {
      if (skipped.has(id)) continue;
      const l = lt.get(id);
      const r = rt.get(id);
      expect(l && r && transactionContentEqual(l, r), `txn ${id}`).toBe(true);
    }
    const rp = remoteView(after.sheet.checkpoints);
    const lp = new Map(after.local.checkpoints.map((c) => [c.id, c]));
    expect([...rp.keys()].sort()).toEqual([...lp.keys()].sort());
    for (const [id, c] of lp) {
      const r = rp.get(id);
      expect(r && checkpointContentEqual(c, r), `checkpoint ${id}`).toBe(true);
    }

    // 2. local DB invariants: live name keys unique, FK holds
    const liveKeys = after.local.categories
      .filter((c) => c.deletedAt === null)
      .map((c) => categoryNameKey(c.name));
    expect(new Set(liveKeys).size).toBe(liveKeys.length);
    for (const t of after.local.transactions) {
      expect(lc.has(t.categoryId), `fk ${t.id}`).toBe(true);
    }

    // 2b. merging never changes the type (sign) of a re-pointed transaction
    for (const c of plan.conflicts) {
      if (c.reason !== "DUPLICATE_CATEGORY_NAME_MERGED") continue;
      expect(lc.get(c.id)?.type).toBe(lc.get(c.winnerId)?.type);
    }
    for (const c of plan.conflicts) {
      if (c.reason !== "DUPLICATE_CATEGORY_NAME_RENAMED") continue;
      expect(lc.get(c.renamedId)?.name).toBe(c.newName);
      expect(lc.get(c.renamedId)?.type).not.toBe(lc.get(c.keptId)?.type);
    }

    // 3. second cycle is a no-op (only persistent sheet problems remain)
    const plan2 = reconcile(toInput(after), { now: NOW2 });
    expect(isEmptyPlan(plan2)).toBe(true);
    for (const c of plan2.conflicts) {
      expect([
        "MISSING_CATEGORY",
        "DUPLICATE_REMOTE_ID",
        "MALFORMED_REMOTE_ROW",
      ]).toContain(c.reason);
    }
  });

  it("generator actually exercises merges, ties, duplicates, skips and repairs", () => {
    const seen = new Set<string>();
    for (const seed of SEEDS) {
      const plan = reconcile(toInput(genWorld(rng(seed))), { now: NOW1 });
      for (const c of plan.conflicts) {
        seen.add(
          c.reason === "MALFORMED_REMOTE_ROW" && c.repaired
            ? "REPAIRED"
            : c.reason,
        );
      }
    }
    expect([...seen].sort()).toEqual([
      "DUPLICATE_CATEGORY_NAME_MERGED",
      "DUPLICATE_CATEGORY_NAME_RENAMED",
      "DUPLICATE_REMOTE_ID",
      "MALFORMED_REMOTE_ROW",
      "MISSING_CATEGORY",
      "REPAIRED",
      "TIE_DIFFERENT_CONTENT",
    ]);
  });
});

describe("reconcile property: checkpoints are exercised", () => {
  it("every checkpoint op kind appears across the seeds", () => {
    const seen = new Set<string>();
    for (const seed of SEEDS) {
      const plan = reconcile(toInput(genWorld(rng(seed))), { now: NOW1 });
      for (const [k, v] of Object.entries(plan.checkpoints)) {
        if (v.length > 0) seen.add(k);
      }
      for (const c of plan.conflicts) {
        if (c.table === "balance_checkpoints") seen.add(c.reason);
      }
    }
    expect([...seen].sort()).toEqual([
      "DUPLICATE_REMOTE_ID",
      "MALFORMED_REMOTE_ROW",
      "TIE_DIFFERENT_CONTENT",
      "pullInsert",
      "pullUpdate",
      "pushAppend",
      "pushUpdate",
    ]);
  });
});
