import { describe, expect, it } from "vitest";
import { categoryNameKey } from "../domain/category-name";
import {
  bumpedTimestamp,
  compareInstants,
  isValidInstant,
  sameInstant,
} from "./instant";
import {
  type CategoryRecord,
  isEmptyPlan,
  type MalformedRemoteRow,
  orderedLocalWrites,
  type ReconcileInput,
  type RemoteRow,
  reconcile,
  type SyncPlan,
  summarizePlan,
  type TransactionRecord,
  typedRename,
} from "./reconcile";

// ---------------------------------------------------------------------------
// fixtures

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const C1 = id(1);
const C2 = id(2);
const C3 = id(3);
const T1 = id(101);
const T2 = id(102);
const T3 = id(103);

/** t(n) = 2026-11-14T01:00:0n.000Z */
const t = (n: number) =>
  new Date(Date.UTC(2026, 10, 14, 1, 0, n)).toISOString();
const NOW = "2026-11-15T00:00:00.000Z";

function cat(
  cid: string,
  name: string,
  u: string,
  over: Partial<CategoryRecord> = {},
): CategoryRecord {
  return {
    id: cid,
    name,
    type: "expense",
    icon: null,
    color: null,
    sortOrder: 0,
    updatedAt: u,
    deletedAt: null,
    origin: "web",
    ...over,
  };
}

function txn(
  tid: string,
  categoryId: string,
  u: string,
  over: Partial<TransactionRecord> = {},
): TransactionRecord {
  return {
    id: tid,
    occurredAt: "2026-11-14T08:56:00+07:00",
    categoryId,
    amount: 28000,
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

interface Side {
  categories?: CategoryRecord[];
  transactions?: TransactionRecord[];
}
interface RemoteSide {
  categories?: RemoteRow<CategoryRecord>[];
  transactions?: RemoteRow<TransactionRecord>[];
  malformed?: MalformedRemoteRow[];
}

function input(local: Side, remote: RemoteSide): ReconcileInput {
  return {
    local: {
      categories: local.categories ?? [],
      transactions: local.transactions ?? [],
    },
    remote: {
      categories: remote.categories ?? [],
      transactions: remote.transactions ?? [],
      malformed: remote.malformed ?? [],
    },
  };
}

/** Compact, readable view of a plan for table assertions. */
function compact(plan: SyncPlan) {
  const table = (p: SyncPlan["categories"] | SyncPlan["transactions"]) => {
    const o: Record<string, string[]> = {};
    const put = (k: string, v: string[]) => {
      if (v.length > 0) o[k] = v;
    };
    put(
      "pushAppend",
      p.pushAppend.map((r) => r.id),
    );
    put(
      "pushUpdate",
      p.pushUpdate.map((u) => `${u.rowIndex}:${u.record.id}`),
    );
    put(
      "pullInsert",
      p.pullInsert.map((r) => r.id),
    );
    put(
      "pullUpdate",
      p.pullUpdate.map((r) => r.id),
    );
    return o;
  };
  const out: Record<string, unknown> = {};
  const c = table(plan.categories);
  const tx = table(plan.transactions);
  if (Object.keys(c).length > 0) out.categories = c;
  if (Object.keys(tx).length > 0) out.transactions = tx;
  if (plan.localFixups.length > 0) {
    out.fixups = plan.localFixups.map(
      (f) => `${f.table}:${f.op}:${f.record.id}`,
    );
  }
  if (plan.conflicts.length > 0) {
    out.conflicts = plan.conflicts.map((k) => `${k.reason}:${k.id ?? "-"}`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// table-driven cases

interface Case {
  name: string;
  local: Side;
  remote: RemoteSide;
  expected: ReturnType<typeof compact>;
  check?: (plan: SyncPlan) => void;
}

const CASES: Case[] = [
  {
    name: "both empty → empty plan",
    local: {},
    remote: {},
    expected: {},
    check: (p) => expect(isEmptyPlan(p)).toBe(true),
  },
  {
    name: "local-only category → push.append",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: {},
    expected: { categories: { pushAppend: [C1] } },
  },
  {
    name: "remote-only category → pull.insert",
    local: {},
    remote: { categories: [row(2, cat(C1, "Cafe", t(1)))] },
    expected: { categories: { pullInsert: [C1] } },
  },
  {
    name: "both, local newer → push.update at rowIndex",
    local: { categories: [cat(C1, "Cafe sữa", t(2))] },
    remote: { categories: [row(5, cat(C1, "Cafe", t(1)))] },
    expected: { categories: { pushUpdate: [`5:${C1}`] } },
  },
  {
    name: "both, remote newer → pull.update",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: { categories: [row(2, cat(C1, "Cafe sữa", t(2)))] },
    expected: { categories: { pullUpdate: [C1] } },
    check: (p) => expect(p.categories.pullUpdate[0]?.name).toBe("Cafe sữa"),
  },
  {
    name: "tie, same content → nothing",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: { categories: [row(2, cat(C1, "Cafe", t(1)))] },
    expected: {},
  },
  {
    name: "tie, different content → remote wins + TIE_DIFFERENT_CONTENT",
    local: {
      categories: [cat(C1, "Cafe", t(1))],
      transactions: [txn(T1, C1, t(1), { amount: 1 })],
    },
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(1)))],
      transactions: [row(3, txn(T1, C1, t(1), { amount: 2 }))],
    },
    expected: {
      transactions: { pullUpdate: [T1] },
      conflicts: [`TIE_DIFFERENT_CONTENT:${T1}`],
    },
    check: (p) => {
      expect(p.transactions.pullUpdate[0]?.amount).toBe(2);
      expect(p.conflicts[0]).toMatchObject({ rowIndex: 3 });
    },
  },
  {
    name: "mixed offsets, same instant + same content → nothing (lexically differ)",
    local: { categories: [cat(C1, "Cafe", "2026-11-14T08:00:00.000+07:00")] },
    remote: { categories: [row(2, cat(C1, "Cafe", "2026-11-14T01:00:00Z"))] },
    expected: {},
  },
  {
    name: "mixed offsets: lexically larger local is actually older → pull",
    local: { categories: [cat(C1, "A", "2026-11-14T08:00:00+07:00")] },
    remote: { categories: [row(2, cat(C1, "B", "2026-11-14T01:00:00.001Z"))] },
    expected: { categories: { pullUpdate: [C1] } },
  },
  {
    name: "mixed offsets: +07:00 later instant than Z → push",
    local: { categories: [cat(C1, "A", "2026-11-14T08:00:01+07:00")] },
    remote: { categories: [row(2, cat(C1, "B", "2026-11-14T01:00:00.999Z"))] },
    expected: { categories: { pushUpdate: [`2:${C1}`] } },
  },
  {
    name: "sheet empty (first sync) → everything push.append, categories first",
    local: {
      categories: [cat(C1, "Cafe", t(1)), cat(C2, "Lương", t(1))],
      transactions: [txn(T1, C1, t(2)), txn(T2, C2, t(2))],
    },
    remote: {},
    expected: {
      categories: { pushAppend: [C1, C2] },
      transactions: { pushAppend: [T1, T2] },
    },
  },
  {
    name: "Android first run (local empty) → everything pull.insert",
    local: {},
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(1)))],
      transactions: [row(2, txn(T1, C1, t(2))), row(3, txn(T2, C1, t(3)))],
    },
    expected: {
      categories: { pullInsert: [C1] },
      transactions: { pullInsert: [T1, T2] },
    },
  },
  {
    name: "delete vs edit: local delete is newer → push the tombstone",
    local: { transactions: [txn(T1, C1, t(3), { deletedAt: t(3) })] },
    remote: { transactions: [row(2, txn(T1, C1, t(2), { amount: 5 }))] },
    expected: { transactions: { pushUpdate: [`2:${T1}`] } },
    check: (p) =>
      expect(p.transactions.pushUpdate[0]?.record.deletedAt).toBe(t(3)),
  },
  {
    name: "delete vs edit: remote delete is newer → pull the tombstone",
    local: {
      categories: [cat(C1, "Cafe", t(1))],
      transactions: [txn(T1, C1, t(2), { amount: 5 })],
    },
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(1)))],
      transactions: [row(2, txn(T1, C1, t(3), { deletedAt: t(3) }))],
    },
    expected: { transactions: { pullUpdate: [T1] } },
  },
  {
    name: "resurrection: remote deleted, local edited later → local wins, un-deletes remote",
    local: { transactions: [txn(T1, C1, t(4), { amount: 9 })] },
    remote: { transactions: [row(7, txn(T1, C1, t(3), { deletedAt: t(3) }))] },
    expected: { transactions: { pushUpdate: [`7:${T1}`] } },
    check: (p) =>
      expect(p.transactions.pushUpdate[0]?.record).toMatchObject({
        deletedAt: null,
        amount: 9,
      }),
  },
  {
    name: "resurrection: local deleted, remote restored later → pull un-delete",
    local: { categories: [cat(C1, "Cafe", t(2), { deletedAt: t(2) })] },
    remote: { categories: [row(2, cat(C1, "Cafe", t(3)))] },
    expected: { categories: { pullUpdate: [C1] } },
    check: (p) => expect(p.categories.pullUpdate[0]?.deletedAt).toBeNull(),
  },
  {
    name: "both deleted at the same instant → nothing",
    local: { categories: [cat(C1, "Cafe", t(2), { deletedAt: t(2) })] },
    remote: {
      categories: [
        row(
          2,
          cat(C1, "Cafe", "2026-11-14T08:00:02+07:00", {
            deletedAt: "2026-11-14T08:00:02+07:00",
          }),
        ),
      ],
    },
    expected: {},
  },
  {
    name: "pulled transaction with unknown category → skipped + MISSING_CATEGORY",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(1)))],
      transactions: [row(4, txn(T1, C3, t(2)))],
    },
    expected: { conflicts: [`MISSING_CATEGORY:${T1}`] },
    check: (p) =>
      expect(p.conflicts[0]).toMatchObject({ categoryId: C3, rowIndex: 4 }),
  },
  {
    name: "remote newer txn version points to unknown category → keep both sides (no push regress)",
    local: {
      categories: [cat(C1, "Cafe", t(1))],
      transactions: [txn(T1, C1, t(1))],
    },
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(1)))],
      transactions: [row(2, txn(T1, C3, t(5)))],
    },
    expected: { conflicts: [`MISSING_CATEGORY:${T1}`] },
  },
  {
    name: "tie + remote version has unknown category → only MISSING_CATEGORY (tie not applied)",
    local: {
      categories: [cat(C1, "Cafe", t(1))],
      transactions: [txn(T1, C1, t(2))],
    },
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(1)))],
      transactions: [row(2, txn(T1, C3, t(2)))],
    },
    expected: { conflicts: [`MISSING_CATEGORY:${T1}`] },
  },
  {
    name: "pulled txn whose category is pulled in the same plan → both inserted",
    local: {},
    remote: {
      categories: [row(2, cat(C2, "Xăng", t(1)))],
      transactions: [row(2, txn(T1, C2, t(1)))],
    },
    expected: {
      categories: { pullInsert: [C2] },
      transactions: { pullInsert: [T1] },
    },
  },
  {
    name: "txn pointing to a soft-deleted category is fine (not missing)",
    local: { categories: [cat(C1, "Cafe", t(2), { deletedAt: t(2) })] },
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(2), { deletedAt: t(2) }))],
      transactions: [row(2, txn(T1, C1, t(1)))],
    },
    expected: { transactions: { pullInsert: [T1] } },
  },
  {
    name: "both-sides-new same name → merge: smaller id wins, loser tombstoned + its txns re-pointed",
    local: {
      categories: [cat(C2, "Cafe", t(5))],
      transactions: [txn(T1, C2, t(5))],
    },
    remote: { categories: [row(2, cat(C1, " cafe", t(3)))] },
    expected: {
      categories: { pushAppend: [C2], pullInsert: [C1] },
      transactions: { pushAppend: [T1] },
      fixups: [`categories:update:${C2}`, `transactions:update:${T1}`],
      conflicts: [`DUPLICATE_CATEGORY_NAME_MERGED:${C2}`],
    },
    check: (p) => {
      const loser = p.categories.pushAppend[0];
      expect(loser?.deletedAt).toBe(NOW);
      expect(loser?.updatedAt).toBe(NOW);
      expect(p.transactions.pushAppend[0]).toMatchObject({
        categoryId: C1,
        updatedAt: NOW,
      });
      expect(p.conflicts[0]).toMatchObject({
        winnerId: C1,
        nameKey: "cafe",
        repointedTransactionIds: [T1],
      });
    },
  },
  {
    name: "smaller id wins even when it was edited later (edit-stable winner)",
    local: { categories: [cat(C1, "Cafe", t(9))] },
    remote: { categories: [row(2, cat(C2, "cafe", t(1)))] },
    expected: {
      categories: { pushAppend: [C1], pushUpdate: [`2:${C2}`] },
      fixups: [`categories:insert:${C2}`],
      conflicts: [`DUPLICATE_CATEGORY_NAME_MERGED:${C2}`],
    },
  },
  {
    name: "same name, same updated_at → smaller id wins",
    local: { categories: [cat(C2, "Cafe", t(1))] },
    remote: { categories: [row(2, cat(C1, "CAFE", t(1)))] },
    expected: {
      categories: { pushAppend: [C2], pullInsert: [C1] },
      fixups: [`categories:update:${C2}`],
      conflicts: [`DUPLICATE_CATEGORY_NAME_MERGED:${C2}`],
    },
  },
  {
    name: "merge with transactions on both sides; remote loser + its remote txn fixed up and pushed back",
    local: {
      categories: [cat(C1, "Ăn", t(1))],
      transactions: [txn(T1, C1, t(1))],
    },
    remote: {
      categories: [row(2, cat(C2, "Ăn".normalize("NFD"), t(4)))],
      transactions: [row(2, txn(T2, C2, t(4))), row(3, txn(T3, C2, t(2)))],
    },
    expected: {
      categories: { pushAppend: [C1], pushUpdate: [`2:${C2}`] },
      transactions: {
        pushAppend: [T1],
        pushUpdate: [`2:${T2}`, `3:${T3}`],
      },
      fixups: [
        `categories:insert:${C2}`,
        `transactions:insert:${T2}`,
        `transactions:insert:${T3}`,
      ],
      conflicts: [`DUPLICATE_CATEGORY_NAME_MERGED:${C2}`],
    },
    check: (p) => {
      for (const u of p.transactions.pushUpdate) {
        expect(u.record.categoryId).toBe(C1);
      }
      expect(p.categories.pushUpdate[0]?.record.deletedAt).toBe(NOW);
    },
  },
  {
    name: "pulled update of a txn pointing to the loser → re-pointed (fixup update, not pullUpdate)",
    local: {
      categories: [cat(C1, "Cafe", t(1))],
      transactions: [txn(T1, C1, t(1))],
    },
    remote: {
      categories: [
        row(2, cat(C1, "Cafe", t(1))),
        row(3, cat(C2, "cafe", t(2))),
      ],
      transactions: [row(2, txn(T1, C2, t(3)))],
    },
    expected: {
      categories: { pushUpdate: [`3:${C2}`] },
      transactions: { pushUpdate: [`2:${T1}`] },
      fixups: [`categories:insert:${C2}`, `transactions:update:${T1}`],
      conflicts: [`DUPLICATE_CATEGORY_NAME_MERGED:${C2}`],
    },
  },
  {
    name: "tombstones applied before deciding: remote deletes the local same-name → no merge",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: {
      categories: [
        row(2, cat(C1, "Cafe", t(3), { deletedAt: t(3) })),
        row(3, cat(C2, "Cafe", t(2))),
      ],
    },
    expected: { categories: { pullUpdate: [C1], pullInsert: [C2] } },
    check: (p) => {
      const w = orderedLocalWrites(p);
      expect(w.map((x) => `${x.op}:${x.record.id}`)).toEqual([
        `update:${C1}`,
        `insert:${C2}`,
      ]);
    },
  },
  {
    name: "three live categories, one key → smallest id wins, two losers",
    local: { categories: [cat(C3, "Cafe", t(3))] },
    remote: {
      categories: [
        row(2, cat(C1, "cafe", t(2))),
        row(3, cat(C2, "CAFE", t(1))),
      ],
    },
    expected: {
      categories: {
        pushAppend: [C3],
        pushUpdate: [`3:${C2}`],
        pullInsert: [C1],
      },
      fixups: [`categories:update:${C3}`, `categories:insert:${C2}`],
      conflicts: [
        `DUPLICATE_CATEGORY_NAME_MERGED:${C2}`,
        `DUPLICATE_CATEGORY_NAME_MERGED:${C3}`,
      ],
    },
  },
  {
    name: "same name, different type → NOT merged: larger id renamed '(chi)', no re-pointing",
    local: { categories: [cat(C1, "Khác", t(1), { type: "income" })] },
    remote: {
      categories: [row(2, cat(C2, "khác", t(2)))],
      transactions: [row(2, txn(T2, C2, t(2)))],
    },
    expected: {
      categories: { pushAppend: [C1], pushUpdate: [`2:${C2}`] },
      transactions: { pullInsert: [T2] },
      fixups: [`categories:insert:${C2}`],
      conflicts: [`DUPLICATE_CATEGORY_NAME_RENAMED:${C2}`],
    },
    check: (p) => {
      expect(p.conflicts[0]).toEqual({
        reason: "DUPLICATE_CATEGORY_NAME_RENAMED",
        table: "categories",
        id: C2,
        keptId: C1,
        renamedId: C2,
        nameKey: "khác",
        newName: "khác (chi)",
      });
      expect(p.categories.pushUpdate[0]?.record).toMatchObject({
        name: "khác (chi)",
        type: "expense",
        deletedAt: null,
        updatedAt: NOW,
      });
      expect(p.transactions.pullInsert[0]?.categoryId).toBe(C2);
    },
  },
  {
    name: "different type, local has the larger id → local renamed '(thu)'; its transactions untouched",
    local: {
      categories: [cat(C2, "Thưởng", t(3), { type: "income" })],
      transactions: [txn(T1, C2, t(3))],
    },
    remote: { categories: [row(2, cat(C1, "Thưởng", t(1)))] },
    expected: {
      categories: { pushAppend: [C2], pullInsert: [C1] },
      transactions: { pushAppend: [T1] },
      fixups: [`categories:update:${C2}`],
      conflicts: [`DUPLICATE_CATEGORY_NAME_RENAMED:${C2}`],
    },
    check: (p) => {
      expect(p.categories.pushAppend[0]?.name).toBe("Thưởng (thu)");
      expect(p.transactions.pushAppend[0]).toMatchObject({
        categoryId: C2,
        updatedAt: t(3),
      });
    },
  },
  {
    name: "rename target already taken → ' 2' appended",
    local: {
      categories: [
        cat(C1, "Khác", t(1), { type: "income" }),
        cat(C3, "KHÁC (chi)", t(1)),
      ],
    },
    remote: { categories: [row(2, cat(C2, "Khác", t(2)))] },
    expected: {
      categories: { pushAppend: [C1, C3], pushUpdate: [`2:${C2}`] },
      fixups: [`categories:insert:${C2}`],
      conflicts: [`DUPLICATE_CATEGORY_NAME_RENAMED:${C2}`],
    },
    check: (p) =>
      expect(p.conflicts[0]).toMatchObject({ newName: "Khác (chi) 2" }),
  },
  {
    name: "mixed group: same-type duplicate merged, other type renamed",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: {
      categories: [
        row(2, cat(C2, "cafe", t(2))),
        row(3, cat(C3, "CAFE", t(3), { type: "income" })),
      ],
      transactions: [row(2, txn(T2, C2, t(2))), row(3, txn(T3, C3, t(3)))],
    },
    expected: {
      categories: {
        pushAppend: [C1],
        pushUpdate: [`2:${C2}`, `3:${C3}`],
      },
      transactions: { pushUpdate: [`2:${T2}`], pullInsert: [T3] },
      fixups: [
        `categories:insert:${C2}`,
        `categories:insert:${C3}`,
        `transactions:insert:${T2}`,
      ],
      conflicts: [
        `DUPLICATE_CATEGORY_NAME_MERGED:${C2}`,
        `DUPLICATE_CATEGORY_NAME_RENAMED:${C3}`,
      ],
    },
    check: (p) => {
      expect(p.transactions.pushUpdate[0]?.record.categoryId).toBe(C1);
      expect(p.conflicts[1]).toMatchObject({
        keptId: C1,
        newName: "CAFE (thu)",
      });
    },
  },
  {
    name: "stale pointer: offline txn on a category merged away by another device → re-pointed (no merge this cycle)",
    local: {
      categories: [cat(C1, "Cafe", t(1)), cat(C2, "Cafe 2", t(1))],
      transactions: [txn(T1, C2, t(6))],
    },
    remote: {
      categories: [
        row(2, cat(C1, "Cafe", t(1))),
        row(3, cat(C2, "cafe", t(5), { deletedAt: t(5) })),
      ],
    },
    expected: {
      categories: { pullUpdate: [C2] },
      transactions: { pushAppend: [T1] },
      fixups: [`transactions:update:${T1}`],
    },
    check: (p) =>
      expect(p.transactions.pushAppend[0]).toMatchObject({
        categoryId: C1,
        updatedAt: NOW,
      }),
  },
  {
    name: "pulled txn on a deleted category with a same-name same-type live one → inserted re-pointed and pushed back",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: {
      categories: [
        row(2, cat(C1, "Cafe", t(1))),
        row(3, cat(C3, "Cafe", t(2), { deletedAt: t(2) })),
      ],
      transactions: [row(2, txn(T1, C3, t(3)))],
    },
    expected: {
      categories: { pullInsert: [C3] },
      transactions: { pushUpdate: [`2:${T1}`] },
      fixups: [`transactions:insert:${T1}`],
    },
  },
  {
    name: "user-deleted category, no same-name live one → its live txns stay on it (FR-12)",
    local: {
      categories: [cat(C1, "Cafe", t(2), { deletedAt: t(2) })],
      transactions: [txn(T1, C1, t(1))],
    },
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(2), { deletedAt: t(2) }))],
      transactions: [row(2, txn(T1, C1, t(1)))],
    },
    expected: {},
  },
  {
    name: "same-name live category of a different type → not re-pointed",
    local: {
      categories: [
        cat(C1, "Cafe", t(1), { type: "income" }),
        cat(C2, "Cafe", t(2), { deletedAt: t(2) }),
      ],
      transactions: [txn(T1, C2, t(1))],
    },
    remote: {},
    expected: {
      categories: { pushAppend: [C1, C2] },
      transactions: { pushAppend: [T1] },
    },
    check: (p) => expect(p.transactions.pushAppend[0]?.categoryId).toBe(C2),
  },
  {
    name: "deleted txn on a merged-away category → not re-pointed",
    local: {
      categories: [
        cat(C1, "Cafe", t(1)),
        cat(C2, "Cafe", t(2), { deletedAt: t(2) }),
      ],
      transactions: [txn(T1, C2, t(3), { deletedAt: t(3) })],
    },
    remote: {
      categories: [
        row(2, cat(C1, "Cafe", t(1))),
        row(3, cat(C2, "Cafe", t(2), { deletedAt: t(2) })),
      ],
      transactions: [row(2, txn(T1, C2, t(3), { deletedAt: t(3) }))],
    },
    expected: {},
  },
  {
    name: "clock skew: now earlier than loser updated_at → bump to loser+1ms",
    local: { categories: [cat(C2, "Cafe", "2026-11-16T00:00:00.000Z")] },
    remote: { categories: [row(2, cat(C1, "Cafe", t(1)))] },
    expected: {
      categories: { pushAppend: [C2], pullInsert: [C1] },
      fixups: [`categories:update:${C2}`],
      conflicts: [`DUPLICATE_CATEGORY_NAME_MERGED:${C2}`],
    },
    check: (p) =>
      expect(p.categories.pushAppend[0]?.updatedAt).toBe(
        "2026-11-16T00:00:00.001Z",
      ),
  },
  {
    name: "duplicate remote id → keep greater updated_at, report stale row",
    local: {},
    remote: {
      categories: [
        row(2, cat(C1, "Cafe mới", t(3))),
        row(9, cat(C1, "Cafe", t(1))),
      ],
    },
    expected: {
      categories: { pullInsert: [C1] },
      conflicts: [`DUPLICATE_REMOTE_ID:${C1}`],
    },
    check: (p) => {
      expect(p.categories.pullInsert[0]?.name).toBe("Cafe mới");
      expect(p.conflicts[0]).toMatchObject({
        keptRowIndex: 2,
        staleRowIndex: 9,
      });
    },
  },
  {
    name: "duplicate remote id, later row newer; local newest → push to the kept row",
    local: { transactions: [txn(T1, C1, t(9))] },
    remote: {
      transactions: [row(2, txn(T1, C1, t(1))), row(6, txn(T1, C1, t(5)))],
    },
    expected: {
      transactions: { pushUpdate: [`6:${T1}`] },
      conflicts: [`DUPLICATE_REMOTE_ID:${T1}`],
    },
    check: (p) =>
      expect(p.conflicts[0]).toMatchObject({
        keptRowIndex: 6,
        staleRowIndex: 2,
      }),
  },
  {
    name: "duplicate remote id with equal updated_at → keep smaller rowIndex",
    local: {},
    remote: {
      categories: [row(4, cat(C1, "B", t(1))), row(3, cat(C1, "A", t(1)))],
    },
    expected: {
      categories: { pullInsert: [C1] },
      conflicts: [`DUPLICATE_REMOTE_ID:${C1}`],
    },
    check: (p) => expect(p.categories.pullInsert[0]?.name).toBe("A"),
  },
  {
    name: "malformed remote row with unknown id → reported, not repaired",
    local: {},
    remote: {
      malformed: [
        {
          table: "transactions",
          rowIndex: 5,
          id: null,
          error: "amount: empty",
        },
      ],
    },
    expected: { conflicts: ["MALFORMED_REMOTE_ROW:-"] },
    check: (p) => expect(p.conflicts[0]).toMatchObject({ repaired: false }),
  },
  {
    name: "malformed remote row whose id exists locally → repaired via push.update (no duplicate append)",
    local: { transactions: [txn(T1, C1, t(1))] },
    remote: {
      malformed: [
        { table: "transactions", rowIndex: 8, id: T1, error: "amount: empty" },
      ],
    },
    expected: {
      transactions: { pushUpdate: [`8:${T1}`] },
      conflicts: [`MALFORMED_REMOTE_ROW:${T1}`],
    },
    check: (p) => expect(p.conflicts[0]).toMatchObject({ repaired: true }),
  },
  {
    name: "malformed row + valid row for same id → valid row used, malformed only reported",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: {
      categories: [row(2, cat(C1, "Cafe", t(1)))],
      malformed: [
        { table: "categories", rowIndex: 3, id: C1, error: "type: unexpected" },
      ],
    },
    expected: { conflicts: [`MALFORMED_REMOTE_ROW:${C1}`] },
  },
  {
    name: "remote row with unparseable updated_at → treated as malformed (no crash)",
    local: { categories: [cat(C1, "Cafe", t(1))] },
    remote: { categories: [row(2, cat(C1, "Cafe", "hôm qua"))] },
    expected: {
      categories: { pushUpdate: [`2:${C1}`] },
      conflicts: [`MALFORMED_REMOTE_ROW:${C1}`],
    },
  },
];

describe("reconcile (table)", () => {
  it("has at least 25 cases", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(25);
  });

  it.each(CASES)("$name", ({ local, remote, expected, check }) => {
    const plan = reconcile(input(local, remote), { now: NOW });
    expect(compact(plan)).toEqual(expected);
    check?.(plan);
  });

  it("rejects an invalid `now`", () => {
    expect(() => reconcile(input({}, {}), { now: "bây giờ" })).toThrow();
  });

  it("does not mutate its input", () => {
    const local = { categories: [cat(C1, "Cafe", t(5))] };
    const remote = { categories: [row(2, cat(C2, "Cafe", t(1)))] };
    const snapshot = JSON.stringify([local, remote]);
    reconcile(input(local, remote), { now: NOW });
    expect(JSON.stringify([local, remote])).toBe(snapshot);
  });
});

describe("orderedLocalWrites / summarizePlan", () => {
  it("categories before transactions; tombstones, then updates, then inserts", () => {
    const plan = reconcile(
      input(
        {
          categories: [cat(C1, "Cafe", t(1)), cat(C3, "Xăng", t(1))],
          transactions: [txn(T1, C1, t(1))],
        },
        {
          categories: [
            row(2, cat(C2, "Mới", t(2))),
            row(3, cat(C3, "Xăng 2", t(2))),
            row(4, cat(C1, "Cafe", t(2), { deletedAt: t(2) })),
          ],
          transactions: [row(2, txn(T2, C2, t(2)))],
        },
      ),
      { now: NOW },
    );
    expect(
      orderedLocalWrites(plan).map((w) => `${w.table}:${w.op}:${w.record.id}`),
    ).toEqual([
      `categories:update:${C1}`,
      `categories:update:${C3}`,
      `categories:insert:${C2}`,
      `transactions:insert:${T2}`,
    ]);
    // T1 is local-only → appended
    expect(summarizePlan(plan)).toEqual({ pulled: 4, pushed: 1, conflicts: 0 });
    expect(isEmptyPlan(plan)).toBe(false);
  });

  it("includes local fixups and counts them as pulled", () => {
    const plan = reconcile(
      input(
        {
          categories: [cat(C2, "Cafe", t(5))],
          transactions: [txn(T1, C2, t(5))],
        },
        { categories: [row(2, cat(C1, "Cafe", t(1)))] },
      ),
      { now: NOW },
    );
    expect(
      orderedLocalWrites(plan).map((w) => `${w.table}:${w.op}:${w.record.id}`),
    ).toEqual([
      `categories:update:${C2}`,
      `categories:insert:${C1}`,
      `transactions:update:${T1}`,
    ]);
    expect(summarizePlan(plan)).toEqual({ pulled: 3, pushed: 2, conflicts: 1 });
  });
});

describe("typedRename", () => {
  it.each([
    ["income", "Khác", [], "Khác (thu)"],
    ["expense", "Khác", [], "Khác (chi)"],
    ["expense", "Khác", ["khác (chi)"], "Khác (chi) 2"],
    ["expense", "Khác", ["khác (chi)", "khác (chi) 2"], "Khác (chi) 3"],
  ] as const)("%s %s taken=%j → %s", (type, name, taken, expected) => {
    expect(typedRename(name, type, new Set(taken))).toBe(expected);
  });

  it("stays within 40 chars (UTF-16) without splitting a surrogate pair", () => {
    const long = `${"a".repeat(36)}☕️😀`;
    const r = typedRename(long, "income", new Set());
    expect(r.length).toBeLessThanOrEqual(40);
    expect(r.endsWith(" (thu)")).toBe(true);
    expect(r).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    const r2 = typedRename(long, "income", new Set([categoryNameKey(r)]));
    expect(r2.length).toBeLessThanOrEqual(40);
    expect(r2.endsWith(" (thu) 2")).toBe(true);
  });
});

// ---------------------------------------------------------------------------

describe("compareInstants", () => {
  it.each([
    [
      "Z vs +07:00 same instant",
      "2026-11-14T01:00:00Z",
      "2026-11-14T08:00:00+07:00",
      0,
    ],
    ["ms vs no ms", "2026-11-14T01:00:00.000Z", "2026-11-14T01:00:00Z", 0],
    [
      "lexical trap",
      "2026-11-14T08:00:00+07:00",
      "2026-11-14T01:00:00.001Z",
      -1,
    ],
    ["negative offset", "2026-11-13T20:00:00-05:00", "2026-11-14T01:00:00Z", 0],
    ["compact offset", "2026-11-14T08:00:00+0700", "2026-11-14T01:00:00Z", 0],
    ["no seconds", "2026-11-14T01:00Z", "2026-11-14T01:00:00Z", 0],
    ["1 ms apart", "2026-11-14T01:00:00.002Z", "2026-11-14T01:00:00.001Z", 1],
    ["sub-ms", "2026-11-14T01:00:00.0011Z", "2026-11-14T01:00:00.001Z", 1],
    [
      "day boundary across offsets",
      "2026-11-15T00:30:00+07:00",
      "2026-11-14T17:29:59.999Z",
      1,
    ],
  ])("%s", (_l, a, b, expected) => {
    expect(compareInstants(a, b)).toBe(expected);
    expect(compareInstants(b, a)).toBe(expected === 0 ? 0 : -expected);
  });

  it.each([
    "",
    "2026-11-14",
    "2026-11-14T01:00:00",
    "2026-02-30T01:00:00Z",
    "2026-11-14T24:00:00Z",
    "2026-11-14T01:00:00+25:00",
    "14/11/2026 08:00",
  ])("rejects %j", (s) => {
    expect(isValidInstant(s)).toBe(false);
    expect(() => compareInstants(s, "2026-11-14T01:00:00Z")).toThrow();
  });

  it("sameInstant handles null", () => {
    expect(sameInstant(null, null)).toBe(true);
    expect(sameInstant(null, "2026-11-14T01:00:00Z")).toBe(false);
    expect(
      sameInstant("2026-11-14T01:00:00Z", "2026-11-14T08:00:00+07:00"),
    ).toBe(true);
  });

  it("bumpedTimestamp = now, or latest previous + 1ms when clock is behind", () => {
    expect(bumpedTimestamp("2026-11-15T07:00:00+07:00", [t(1)])).toBe(
      "2026-11-15T00:00:00.000Z",
    );
    expect(bumpedTimestamp(t(1), ["2026-11-14T08:00:05.500+07:00", t(2)])).toBe(
      "2026-11-14T01:00:05.501Z",
    );
  });
});
