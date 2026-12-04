/**
 * Two-device model (sync-protocol §6 property test): devices A and B, one
 * sheet. Random local ops (incl. same-name category creates on both sides,
 * same name with different type), interleaved solo syncs and "concurrent"
 * syncs (both plan from the same sheet snapshot, then apply in order), then
 * settle rounds. Fixed seeds, hand-rolled PRNG.
 */
import { describe, expect, it } from "vitest";
import { categoryNameKey } from "../domain/category-name";
import { compareInstants } from "./instant";
import {
  type CategoryRecord,
  categoryContentEqual,
  isEmptyPlan,
  orderedLocalWrites,
  type ReconcileInput,
  reconcile,
  type SyncPlan,
  type TransactionRecord,
  transactionContentEqual,
} from "./reconcile";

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
    next,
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
const NAMES = ["Cafe", "cafe", "Ăn", "Ăn".normalize("NFD"), "Lương"];
const BASE_MS = Date.UTC(2026, 10, 14, 1, 0, 0);

interface Device {
  name: "A" | "B";
  cats: Map<string, CategoryRecord>;
  txns: Map<string, TransactionRecord>;
  /** Clock skew vs the global clock, ms. */
  skewMs: number;
  /** B writes timestamps with +07:00, A with Z (mixed offsets). */
  vnOffset: boolean;
}

interface Sheet {
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
}

interface Sim {
  r: Rng;
  tick: number;
  usedIds: Set<number>;
  A: Device;
  B: Device;
  sheet: Sheet;
  seen: Set<string>;
  /** loser>winner pairs of every merge planned on any device. */
  merges: Set<string>;
}

function stamp(sim: Sim, d: Device): string {
  sim.tick += 1;
  const ms = BASE_MS + sim.tick + d.skewMs;
  if (!d.vnOffset) return new Date(ms).toISOString();
  return new Date(ms + 7 * 3600_000).toISOString().replace("Z", "+07:00");
}

function freshId(sim: Sim): string {
  for (;;) {
    const n = 1 + sim.r.int(9999);
    if (!sim.usedIds.has(n)) {
      sim.usedIds.add(n);
      return uid(n);
    }
  }
}

const live = <T extends { deletedAt: string | null }>(m: Map<string, T>) =>
  [...m.values()].filter((x) => x.deletedAt === null);

function keyTaken(d: Device, name: string, exceptId?: string): boolean {
  const k = categoryNameKey(name);
  return live(d.cats).some(
    (c) => c.id !== exceptId && categoryNameKey(c.name) === k,
  );
}

/** One random local write, honouring what core services enforce. */
function localOp(sim: Sim, d: Device): void {
  const { r } = sim;
  const cats = live(d.cats);
  const txns = live(d.txns);
  const op = r.int(10);
  if (op <= 1 || cats.length === 0) {
    const name = r.pick(NAMES);
    if (keyTaken(d, name)) return;
    const id = freshId(sim);
    d.cats.set(id, {
      id,
      name: name.normalize("NFC"),
      type: r.chance(0.7) ? "expense" : "income",
      icon: null,
      color: null,
      sortOrder: 0,
      updatedAt: stamp(sim, d),
      deletedAt: null,
      origin: d.name === "A" ? "web" : "android",
    });
  } else if (op === 2) {
    const c = r.pick(cats);
    const u = stamp(sim, d);
    if (r.chance(0.5)) {
      const name = r.pick(NAMES).normalize("NFC");
      if (keyTaken(d, name, c.id)) return;
      d.cats.set(c.id, { ...c, name, updatedAt: u });
    } else {
      const used = [...d.txns.values()].some((t) => t.categoryId === c.id);
      if (used) d.cats.set(c.id, { ...c, sortOrder: r.int(5), updatedAt: u });
      else {
        const type = c.type === "income" ? "expense" : "income";
        d.cats.set(c.id, { ...c, type, updatedAt: u });
      }
    }
  } else if (op === 3) {
    const c = r.pick(cats);
    const u = stamp(sim, d);
    d.cats.set(c.id, { ...c, deletedAt: u, updatedAt: u });
  } else if (op <= 6 || txns.length === 0) {
    const id = freshId(sim);
    d.txns.set(id, {
      id,
      occurredAt: "2026-11-14T08:56:00+07:00",
      categoryId: r.pick(cats).id,
      amount: 1000 * (1 + r.int(5)),
      note: null,
      updatedAt: stamp(sim, d),
      deletedAt: null,
      origin: "web",
    });
  } else if (op <= 8) {
    const t = r.pick(txns);
    const u = stamp(sim, d);
    if (r.chance(0.5)) {
      d.txns.set(t.id, { ...t, amount: t.amount + 1000, updatedAt: u });
    } else {
      d.txns.set(t.id, { ...t, categoryId: r.pick(cats).id, updatedAt: u });
    }
  } else {
    const t = r.pick(txns);
    const u = stamp(sim, d);
    d.txns.set(t.id, { ...t, deletedAt: u, updatedAt: u });
  }
}

function inputFor(d: Device, sheet: Sheet): ReconcileInput {
  return {
    local: {
      categories: [...d.cats.values()],
      transactions: [...d.txns.values()],
    },
    remote: {
      categories: sheet.categories.map((record, i) => ({
        rowIndex: i + 2,
        record,
      })),
      transactions: sheet.transactions.map((record, i) => ({
        rowIndex: i + 2,
        record,
      })),
    },
  };
}

function plan(sim: Sim, d: Device, sheet: Sheet): SyncPlan {
  const p = reconcile(inputFor(d, sheet), { now: stamp(sim, d) });
  const merged = new Set(
    p.conflicts.flatMap((c) =>
      c.reason === "DUPLICATE_CATEGORY_NAME_MERGED"
        ? c.repointedTransactionIds
        : [],
    ),
  );
  for (const c of p.conflicts) {
    sim.seen.add(c.reason);
    if (c.reason === "DUPLICATE_CATEGORY_NAME_MERGED") {
      // edit-stable winner: no device may ever merge the other way round
      expect(
        sim.merges.has(`${c.winnerId}>${c.id}`),
        `opposite merge ${c.id}`,
      ).toBe(false);
      sim.merges.add(`${c.id}>${c.winnerId}`);
    }
  }
  for (const f of p.localFixups) {
    if (f.table === "transactions" && !merged.has(f.record.id)) {
      sim.seen.add("STALE_POINTER_REPOINTED");
    }
  }
  return p;
}

function applyLocal(d: Device, p: SyncPlan): void {
  for (const w of orderedLocalWrites(p)) {
    if (w.table !== "categories" && w.table !== "transactions") continue; // not modelled here
    const map: Map<string, unknown> =
      w.table === "categories" ? d.cats : d.txns;
    expect(map.has(w.record.id), `${d.name} ${w.op} ${w.record.id}`).toBe(
      w.op === "update",
    );
    if (w.table === "categories") d.cats.set(w.record.id, w.record);
    else d.txns.set(w.record.id, w.record);
  }
}

function applyRemote(sheet: Sheet, p: SyncPlan): void {
  for (const u of p.categories.pushUpdate) {
    expect(sheet.categories[u.rowIndex - 2]).toBeDefined();
    sheet.categories[u.rowIndex - 2] = u.record;
  }
  sheet.categories.push(...p.categories.pushAppend);
  for (const u of p.transactions.pushUpdate) {
    expect(sheet.transactions[u.rowIndex - 2]).toBeDefined();
    sheet.transactions[u.rowIndex - 2] = u.record;
  }
  sheet.transactions.push(...p.transactions.pushAppend);
}

/** Returns true when the cycle changed nothing. */
function soloSync(sim: Sim, d: Device): boolean {
  const p = plan(sim, d, sim.sheet);
  applyLocal(d, p);
  applyRemote(sim.sheet, p);
  return isEmptyPlan(p);
}

function concurrentSync(sim: Sim): void {
  const snapshot: Sheet = {
    categories: [...sim.sheet.categories],
    transactions: [...sim.sheet.transactions],
  };
  const pa = plan(sim, sim.A, snapshot);
  const pb = plan(sim, sim.B, snapshot);
  applyLocal(sim.A, pa);
  applyRemote(sim.sheet, pa);
  applyLocal(sim.B, pb);
  applyRemote(sim.sheet, pb);
}

function sheetView<T extends { id: string; updatedAt: string }>(
  rows: T[],
): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of rows) {
    const prev = out.get(r.id);
    if (
      prev === undefined ||
      compareInstants(r.updatedAt, prev.updatedAt) > 0
    ) {
      out.set(r.id, r);
    }
  }
  return out;
}

function sameMaps<T>(
  a: Map<string, T>,
  b: Map<string, T>,
  eq: (x: T, y: T) => boolean,
  label: string,
): void {
  expect([...a.keys()].sort(), label).toEqual([...b.keys()].sort());
  for (const [id, x] of a) {
    const y = b.get(id);
    expect(y !== undefined && eq(x, y), `${label} ${id}`).toBe(true);
  }
}

function assertInvariants(
  label: string,
  cats: Map<string, CategoryRecord>,
  txns: Map<string, TransactionRecord>,
) {
  const liveCats = live(cats);
  const keys = liveCats.map((c) => categoryNameKey(c.name));
  expect(new Set(keys).size, `${label} live name keys unique`).toBe(
    keys.length,
  );
  for (const t of live(txns)) {
    const c = cats.get(t.categoryId);
    expect(c, `${label} fk ${t.id}`).toBeDefined();
    if (c === undefined || c.deletedAt === null) continue;
    const sibling = liveCats.find(
      (o) =>
        o.type === c.type &&
        categoryNameKey(o.name) === categoryNameKey(c.name),
    );
    expect(
      sibling,
      `${label} live txn ${t.id} on merged-away category`,
    ).toBeUndefined();
  }
}

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);
const STEPS = 40;
const MAX_SETTLE_ROUNDS = 6;
const allSeen = new Set<string>();
let worstSettle = 0;

describe("reconcile two-device model", () => {
  it.each(SEEDS)("seed %i converges", (seed) => {
    const r = rng(seed);
    const sim: Sim = {
      r,
      tick: 0,
      usedIds: new Set(),
      A: {
        name: "A",
        cats: new Map(),
        txns: new Map(),
        skewMs: 0,
        vnOffset: false,
      },
      B: {
        name: "B",
        cats: new Map(),
        txns: new Map(),
        skewMs: r.pick([0, -3, 3]),
        vnOffset: true,
      },
      sheet: { categories: [], transactions: [] },
      seen: allSeen,
      merges: new Set(),
    };
    for (let i = 0; i < STEPS; i++) {
      const x = r.next();
      if (x < 0.55) localOp(sim, r.chance(0.5) ? sim.A : sim.B);
      else if (x < 0.85) soloSync(sim, r.chance(0.5) ? sim.A : sim.B);
      else concurrentSync(sim);
    }
    // settle: A, B, A, B… until a full round changes nothing
    let rounds = 0;
    for (;;) {
      rounds += 1;
      const quietA = soloSync(sim, sim.A);
      const quietB = soloSync(sim, sim.B);
      if (quietA && quietB) break;
      expect(rounds, "settle rounds").toBeLessThan(MAX_SETTLE_ROUNDS);
    }
    worstSettle = Math.max(worstSettle, rounds);

    const sc = sheetView(sim.sheet.categories);
    const st = sheetView(sim.sheet.transactions);
    sameMaps(sim.A.cats, sim.B.cats, categoryContentEqual, "A/B categories");
    sameMaps(sim.A.cats, sc, categoryContentEqual, "A/sheet categories");
    sameMaps(sim.A.txns, sim.B.txns, transactionContentEqual, "A/B txns");
    sameMaps(sim.A.txns, st, transactionContentEqual, "A/sheet txns");
    assertInvariants("A", sim.A.cats, sim.A.txns);
    assertInvariants("B", sim.B.cats, sim.B.txns);

    // the extra round is a no-op with no conflicts at all
    for (const d of [sim.A, sim.B]) {
      const p = reconcile(inputFor(d, sim.sheet), { now: stamp(sim, d) });
      expect(isEmptyPlan(p)).toBe(true);
      expect(p.conflicts).toEqual([]);
    }
  });

  it("exercised merges, renames, stale-pointer re-points and ties; settled fast", () => {
    for (const k of [
      "DUPLICATE_CATEGORY_NAME_MERGED",
      "DUPLICATE_CATEGORY_NAME_RENAMED",
      "STALE_POINTER_REPOINTED",
      "TIE_DIFFERENT_CONTENT",
    ]) {
      expect(allSeen, k).toContain(k);
    }
    expect(worstSettle).toBeLessThanOrEqual(3);
  });

  it.each([
    ["A edits last", "A"],
    ["B edits last", "B"],
  ] as const)(
    "scripted: both devices merge the same duplicate pair from different snapshots (%s) → exactly one survivor",
    (_l, last) => {
      const sim: Sim = {
        r: rng(1),
        tick: 0,
        usedIds: new Set(),
        A: {
          name: "A",
          cats: new Map(),
          txns: new Map(),
          skewMs: 0,
          vnOffset: false,
        },
        B: {
          name: "B",
          cats: new Map(),
          txns: new Map(),
          skewMs: 0,
          vnOffset: true,
        },
        sheet: { categories: [], transactions: [] },
        seen: new Set(),
        merges: new Set(),
      };
      const mk = (d: Device, id: string, name: string) =>
        d.cats.set(id, {
          id,
          name,
          type: "expense",
          icon: null,
          color: null,
          sortOrder: 0,
          updatedAt: stamp(sim, d),
          deletedAt: null,
          origin: "web",
        });
      const touch = (d: Device, id: string) => {
        const c = d.cats.get(id);
        if (c)
          d.cats.set(id, {
            ...c,
            sortOrder: c.sortOrder + 1,
            updatedAt: stamp(sim, d),
          });
      };
      mk(sim.A, uid(20), "Cafe"); // larger id on A
      mk(sim.B, uid(10), "cafe");
      concurrentSync(sim); // both appended, nobody saw the duplicate yet
      // each device edits its own copy → its own copy is the NEWER one locally
      if (last === "A") {
        touch(sim.B, uid(10));
        touch(sim.A, uid(20));
      } else {
        touch(sim.A, uid(20));
        touch(sim.B, uid(10));
      }
      concurrentSync(sim); // both plan the merge from the same stale snapshot
      for (let i = 0; i < 4; i++) {
        soloSync(sim, sim.A);
        soloSync(sim, sim.B);
      }
      for (const d of [sim.A, sim.B]) {
        expect(live(d.cats).map((c) => c.id)).toEqual([uid(10)]);
      }
    },
  );
});
