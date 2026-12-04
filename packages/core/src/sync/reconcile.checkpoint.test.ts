/**
 * `balance_checkpoints` in reconcile (ADR 17): plain LWW + soft delete like
 * `transactions`, resolved after categories / transactions, no fixups.
 */
import { describe, expect, it } from "vitest";
import {
  type CategoryRecord,
  type CheckpointRecord,
  checkpointContentEqual,
  isEmptyPlan,
  type MalformedRemoteRow,
  orderedLocalWrites,
  type RemoteRow,
  reconcile,
  type SyncPlan,
  summarizePlan,
  type TablePlan,
  type TransactionRecord,
} from "./reconcile";
import { blankRow, buildSheetWrites, rowRange } from "./sheet-writes";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const P1 = id(201);
const P2 = id(202);
/** t(n) = 2026-11-14T01:00:0n.000Z */
const t = (n: number) =>
  new Date(Date.UTC(2026, 10, 14, 1, 0, n)).toISOString();
const NOW = "2026-11-15T00:00:00.000Z";

function cp(
  pid: string,
  u: string,
  over: Partial<CheckpointRecord> = {},
): CheckpointRecord {
  return {
    id: pid,
    at: "2026-11-01T00:00:00+07:00",
    amount: 134_137_924,
    note: null,
    updatedAt: u,
    deletedAt: null,
    origin: "web",
    ...over,
  };
}
const row = <T>(rowIndex: number, record: T): RemoteRow<T> => ({
  rowIndex,
  record,
});

function plan(
  local: CheckpointRecord[],
  remote: RemoteRow<CheckpointRecord>[],
  malformed: MalformedRemoteRow[] = [],
): SyncPlan {
  return reconcile(
    {
      local: { categories: [], transactions: [], checkpoints: local },
      remote: {
        categories: [],
        transactions: [],
        checkpoints: remote,
        malformed,
      },
    },
    { now: NOW },
  );
}

const empty: TablePlan<CheckpointRecord> = {
  pushAppend: [],
  pushUpdate: [],
  pullInsert: [],
  pullUpdate: [],
};

describe("reconcile: checkpoints (table)", () => {
  const L = cp(P1, t(2), { amount: 1 });
  const R = cp(P1, t(1), { amount: 2 });

  it.each<{
    name: string;
    local: CheckpointRecord[];
    remote: RemoteRow<CheckpointRecord>[];
    expected: Partial<TablePlan<CheckpointRecord>>;
    conflicts?: string[];
  }>([
    {
      name: "only local → append",
      local: [L],
      remote: [],
      expected: { pushAppend: [L] },
    },
    {
      name: "only remote → pull insert",
      local: [],
      remote: [row(2, R)],
      expected: { pullInsert: [R] },
    },
    {
      name: "local newer → push update at its row",
      local: [L],
      remote: [row(7, R)],
      expected: { pushUpdate: [{ rowIndex: 7, record: L }] },
    },
    {
      name: "remote newer → pull update",
      local: [cp(P1, t(1))],
      remote: [row(2, cp(P1, t(3), { amount: 9 }))],
      expected: { pullUpdate: [cp(P1, t(3), { amount: 9 })] },
    },
    {
      name: "equal (same instant, other offset) → nothing",
      local: [cp(P1, "2026-11-14T08:00:01+07:00")],
      remote: [row(2, cp(P1, t(1)))],
      expected: {},
    },
    {
      name: "tie, different content → remote wins, reported",
      local: [cp(P1, t(1), { amount: 1 })],
      remote: [row(3, cp(P1, t(1), { amount: 2 }))],
      expected: { pullUpdate: [cp(P1, t(1), { amount: 2 })] },
      conflicts: ["TIE_DIFFERENT_CONTENT"],
    },
    {
      name: "remote soft delete newer → pulled (tombstone)",
      local: [cp(P1, t(1))],
      remote: [row(2, cp(P1, t(2), { deletedAt: t(2) }))],
      expected: { pullUpdate: [cp(P1, t(2), { deletedAt: t(2) })] },
    },
    {
      name: "local soft delete newer → pushed",
      local: [cp(P1, t(3), { deletedAt: t(3) })],
      remote: [row(2, cp(P1, t(1)))],
      expected: {
        pushUpdate: [
          { rowIndex: 2, record: cp(P1, t(3), { deletedAt: t(3) }) },
        ],
      },
    },
    {
      name: "revive: remote deleted, local edited later → live pushed",
      local: [cp(P1, t(4), { amount: 5 })],
      remote: [row(2, cp(P1, t(3), { deletedAt: t(3) }))],
      expected: {
        pushUpdate: [{ rowIndex: 2, record: cp(P1, t(4), { amount: 5 }) }],
      },
    },
    {
      name: "both deleted, newer tombstone wins",
      local: [cp(P1, t(2), { deletedAt: t(2) })],
      remote: [row(2, cp(P1, t(5), { deletedAt: t(5) }))],
      expected: { pullUpdate: [cp(P1, t(5), { deletedAt: t(5) })] },
    },
    {
      name: "negative / zero amounts are ordinary values",
      local: [cp(P1, t(2), { amount: -5 })],
      remote: [row(2, cp(P1, t(1), { amount: 0 }))],
      expected: {
        pushUpdate: [{ rowIndex: 2, record: cp(P1, t(2), { amount: -5 }) }],
      },
    },
    {
      name: "independent ids: one appended, one pulled",
      local: [cp(P1, t(1))],
      remote: [row(2, cp(P2, t(1)))],
      expected: { pushAppend: [cp(P1, t(1))], pullInsert: [cp(P2, t(1))] },
    },
    {
      name: "duplicate remote rows: newest kept, stale reported",
      local: [],
      remote: [row(2, cp(P1, t(1))), row(3, cp(P1, t(2), { amount: 3 }))],
      expected: { pullInsert: [cp(P1, t(2), { amount: 3 })] },
      conflicts: ["DUPLICATE_REMOTE_ID"],
    },
  ])("$name", ({ local, remote, expected, conflicts = [] }) => {
    const p = plan(local, remote);
    expect(p.checkpoints).toEqual({ ...empty, ...expected });
    expect(p.conflicts.map((c) => c.reason)).toEqual(conflicts);
    for (const c of p.conflicts) {
      expect(c.table).toBe("balance_checkpoints");
    }
    // the other tables are untouched
    expect(p.categories).toEqual(empty);
    expect(p.transactions).toEqual(empty);
  });

  it("case 12: two devices edit the same checkpoint → larger updated_at wins on both", () => {
    const base = cp(P1, t(1));
    const web = cp(P1, t(5), { amount: 100, origin: "web" });
    const android = cp(P1, t(3), { amount: 200, origin: "android" });
    // sheet holds the base; web syncs first
    const p1 = plan([web], [row(2, base)]);
    expect(p1.checkpoints.pushUpdate).toEqual([{ rowIndex: 2, record: web }]);
    // android (older edit) syncs next: pulls web's
    const p2 = plan([android], [row(2, web)]);
    expect(p2.checkpoints.pullUpdate).toEqual([web]);
    expect(p2.checkpoints.pushUpdate).toEqual([]);
    // the other order: android first, then web still wins
    const p3 = plan([android], [row(2, base)]);
    expect(p3.checkpoints.pushUpdate).toEqual([
      { rowIndex: 2, record: android },
    ]);
    const p4 = plan([web], [row(2, android)]);
    expect(p4.checkpoints.pushUpdate).toEqual([{ rowIndex: 2, record: web }]);
  });

  it("malformed row with a known local id is repaired in place; unknown id only reported", () => {
    const m: MalformedRemoteRow[] = [
      { table: "balance_checkpoints", rowIndex: 4, id: P1, error: "bad" },
      { table: "balance_checkpoints", rowIndex: 5, id: P2, error: "bad" },
    ];
    const p = plan([cp(P1, t(1))], [], m);
    expect(p.checkpoints).toEqual({
      ...empty,
      pushUpdate: [{ rowIndex: 4, record: cp(P1, t(1)) }],
    });
    expect(
      p.conflicts.map((c) =>
        c.reason === "MALFORMED_REMOTE_ROW" ? [c.id, c.repaired] : c.reason,
      ),
    ).toEqual([
      [P1, true],
      [P2, false],
    ]);
  });

  it("a remote row with an unparseable updated_at is treated as malformed", () => {
    const p = plan([], [row(2, cp(P1, "nope"))]);
    expect(p.checkpoints).toEqual(empty);
    expect(p.conflicts).toMatchObject([
      {
        reason: "MALFORMED_REMOTE_ROW",
        table: "balance_checkpoints",
        rowIndex: 2,
      },
    ]);
  });

  it("missing `checkpoints` input = none (older callers)", () => {
    const p = reconcile(
      {
        local: { categories: [], transactions: [] },
        remote: { categories: [], transactions: [] },
      },
      { now: NOW },
    );
    expect(p.checkpoints).toEqual(empty);
    expect(isEmptyPlan(p)).toBe(true);
  });

  it("a second reconcile after applying the plan is a no-op", () => {
    const local = [cp(P1, t(3)), cp(P2, t(1), { deletedAt: t(1) })];
    const remote = [row(2, cp(P1, t(1))), row(3, cp(id(203), t(2)))];
    const p = plan(local, remote);
    const after = new Map(local.map((c) => [c.id, c]));
    for (const w of orderedLocalWrites(p)) {
      if (w.table === "balance_checkpoints") after.set(w.record.id, w.record);
    }
    const sheet = [...remote];
    for (const u of p.checkpoints.pushUpdate) {
      sheet[u.rowIndex - 2] = row(u.rowIndex, u.record);
    }
    for (const r of p.checkpoints.pushAppend) {
      sheet.push(row(2 + sheet.length, r));
    }
    const again = plan([...after.values()], sheet);
    expect(isEmptyPlan(again)).toBe(true);
    for (const r of sheet) {
      const l = after.get(r.record.id);
      expect(l && checkpointContentEqual(l, r.record)).toBe(true);
    }
  });
});

describe("plan helpers with checkpoints", () => {
  const cat: CategoryRecord = {
    id: id(1),
    name: "Cafe",
    type: "expense",
    icon: null,
    color: null,
    sortOrder: 0,
    updatedAt: t(1),
    deletedAt: null,
    origin: "web",
  };
  const txn: TransactionRecord = {
    id: id(101),
    occurredAt: "2026-11-14T08:56:00+07:00",
    categoryId: id(1),
    amount: 1,
    note: null,
    updatedAt: t(1),
    deletedAt: null,
    origin: "web",
  };

  it("orderedLocalWrites: categories, transactions, then checkpoints; summarizePlan counts them", () => {
    const p = reconcile(
      {
        local: {
          categories: [],
          transactions: [],
          checkpoints: [cp(P2, t(1))],
        },
        remote: {
          categories: [row(2, cat)],
          transactions: [row(2, txn)],
          checkpoints: [row(2, cp(P1, t(1)))],
        },
      },
      { now: NOW },
    );
    expect(orderedLocalWrites(p).map((w) => w.table)).toEqual([
      "categories",
      "transactions",
      "balance_checkpoints",
    ]);
    expect(summarizePlan(p)).toEqual({ pulled: 3, pushed: 1, conflicts: 0 });
  });

  it("buildSheetWrites: checkpoint updates after transactions, own append list, stale duplicates blanked A:J", () => {
    const p = plan(
      [cp(P1, t(5)), cp(P2, t(1))],
      [
        row(2, cp(P1, t(1))),
        row(3, cp(id(203), t(2))),
        row(4, cp(id(203), t(1))),
      ],
    );
    const sw = buildSheetWrites(p, new Map());
    expect(sw.updates.map((u) => u.range)).toEqual([
      rowRange("balance_checkpoints", 2),
      rowRange("balance_checkpoints", 4),
    ]);
    expect(rowRange("balance_checkpoints", 2)).toBe(
      "balance_checkpoints!A2:J2",
    );
    expect(sw.updates[1]?.values).toEqual([blankRow("balance_checkpoints")]);
    expect(blankRow("balance_checkpoints")).toHaveLength(10);
    expect(sw.appendLww.checkpoints).toHaveLength(1);
    expect(sw.appendLww.checkpoints[0]?.[3]).toBe(P2);
    expect(sw.appendCategories).toEqual([]);
    expect(sw.appendTransactions).toEqual([]);
    expect(sw.blanked).toEqual([{ table: "balance_checkpoints", rowIndex: 4 }]);
  });
});
