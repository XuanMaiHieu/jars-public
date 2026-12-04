import { describe, expect, it } from "vitest";
import { categoryNameKey } from "../domain/category-name";
import {
  CATEGORY_NAME_MAX_LENGTH,
  categoryNameSchema,
} from "../domain/schemas";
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
} from "./reconcile";
import {
  decodeCategoryTab,
  decodeTransactionTab,
  encodeCategoryRow,
  encodeTransactionRow,
} from "./row-codec";

const uid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const C1 = uid(1);
const C2 = uid(2);
const C3 = uid(3);
const T1 = uid(101);
const T2 = uid(102);

const NOW = "2026-11-15T00:00:00.000Z";
const NOW2 = "2026-11-15T00:05:00.000Z";

/** Unpaired UTF-16 surrogate regex. */
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function cat(
  id: string,
  name: string,
  updatedAt: string,
  over: Partial<CategoryRecord> = {},
): CategoryRecord {
  return {
    id,
    name,
    type: "expense",
    icon: null,
    color: null,
    sortOrder: 0,
    updatedAt,
    deletedAt: null,
    origin: "web",
    ...over,
  };
}

function txn(
  id: string,
  categoryId: string,
  updatedAt: string,
  over: Partial<TransactionRecord> = {},
): TransactionRecord {
  return {
    id,
    occurredAt: "2026-11-14T08:56:00+07:00",
    categoryId,
    amount: 28000,
    note: null,
    updatedAt,
    deletedAt: null,
    origin: "web",
    ...over,
  };
}

const row = <T>(rowIndex: number, record: T): RemoteRow<T> => ({
  rowIndex,
  record,
});

// ---------------------------------------------------------------------------
// Case 2: 40-char category name ending in emoji renamed to (thu)/(chi)

describe("40-char category names with trailing emoji on rename", () => {
  it.each<[string, CategoryRecord["type"], string]>([
    ["single astral emoji at end", "expense", `${"a".repeat(38)}😀`],
    ["two astral emojis at end", "income", `${"a".repeat(36)}😀🍜`],
    [
      "emoji straddling the 34-unit cut boundary",
      "expense",
      `${"a".repeat(33)}🍜${"b".repeat(5)}`,
    ],
    ["40 UTF-16 units made entirely of emojis", "expense", "😀".repeat(20)],
  ])("%s (%s)", (_label, type, name40) => {
    expect(name40.length).toBe(CATEGORY_NAME_MAX_LENGTH);
    const keptType: CategoryRecord["type"] =
      type === "expense" ? "income" : "expense";

    const plan = reconcile(
      {
        local: {
          categories: [
            cat(C1, name40, "2026-11-14T01:00:00.000Z", { type: keptType }),
          ],
          transactions: [],
        },
        remote: {
          categories: [
            row(2, cat(C2, name40, "2026-11-14T01:00:01.000Z", { type })),
          ],
          transactions: [],
        },
      },
      { now: NOW },
    );

    expect(plan.conflicts).toHaveLength(1);
    const conflict = plan.conflicts[0];
    expect(conflict?.reason).toBe("DUPLICATE_CATEGORY_NAME_RENAMED");
    if (conflict?.reason === "DUPLICATE_CATEGORY_NAME_RENAMED") {
      expect(conflict.newName.length).toBeLessThanOrEqual(
        CATEGORY_NAME_MAX_LENGTH,
      );
      expect(
        conflict.newName.endsWith(type === "income" ? " (thu)" : " (chi)"),
      ).toBe(true);
      expect(conflict.newName).not.toMatch(LONE_SURROGATE_RE);
      expect(categoryNameSchema.safeParse(conflict.newName).success).toBe(true);
    }
  });

  it("handles collision suffix ' 2' while keeping <= 40 chars and intact surrogate pairs", () => {
    const name40 = `${"a".repeat(36)}😀🍜`;
    const firstRename = `${"a".repeat(34)} (thu)`;
    expect(name40.length).toBe(CATEGORY_NAME_MAX_LENGTH);

    const plan = reconcile(
      {
        local: {
          categories: [
            cat(C1, name40, "2026-11-14T01:00:00.000Z", { type: "expense" }),
            cat(C3, firstRename, "2026-11-14T01:00:00.000Z", {
              type: "income",
            }),
          ],
          transactions: [],
        },
        remote: {
          categories: [
            row(
              2,
              cat(C2, name40, "2026-11-14T01:00:01.000Z", { type: "income" }),
            ),
          ],
          transactions: [],
        },
      },
      { now: NOW },
    );

    const renamed = plan.conflicts.find(
      (c) => c.reason === "DUPLICATE_CATEGORY_NAME_RENAMED",
    );
    expect(renamed).toBeDefined();
    if (renamed?.reason === "DUPLICATE_CATEGORY_NAME_RENAMED") {
      expect(renamed.newName).toBe(`${"a".repeat(32)} (thu) 2`);
      expect(renamed.newName.length).toBe(CATEGORY_NAME_MAX_LENGTH);
      expect(renamed.newName).not.toMatch(LONE_SURROGATE_RE);
      expect(categoryNameSchema.safeParse(renamed.newName).success).toBe(true);
    }
  });

  // Bug in typedRename (reconcile.ts): truncates by Unicode code point (`[...name]`)
  // instead of grapheme cluster (`Intl.Segmenter`), so a 40-char name ending with a
  // multi-code-point ZWJ emoji (`👨‍👩‍👧‍👦`, 11 UTF-16 units) gets chopped mid-emoji
  // into `👨‍👩 (chi)` instead of dropping the whole emoji grapheme.
  it.fails("does not split a multi-code-point ZWJ emoji grapheme at the end of a 40-char name", () => {
    const family = "👨‍👩‍👧‍👦";
    const name40 = `${"a".repeat(29)}${family}`;
    expect(name40.length).toBe(CATEGORY_NAME_MAX_LENGTH);

    const plan = reconcile(
      {
        local: {
          categories: [
            cat(C1, name40, "2026-11-14T01:00:00.000Z", { type: "income" }),
          ],
          transactions: [],
        },
        remote: {
          categories: [
            row(
              2,
              cat(C2, name40, "2026-11-14T01:00:01.000Z", {
                type: "expense",
              }),
            ),
          ],
          transactions: [],
        },
      },
      { now: NOW },
    );

    const conflict = plan.conflicts[0];
    expect(conflict?.reason).toBe("DUPLICATE_CATEGORY_NAME_RENAMED");
    if (conflict?.reason === "DUPLICATE_CATEGORY_NAME_RENAMED") {
      // Expect the whole ZWJ emoji to be dropped rather than broken into "👨‍👩".
      expect(conflict.newName).toBe(`${"a".repeat(29)} (chi)`);
    }
  });
});

// ---------------------------------------------------------------------------
// Case 3: 1 ms updated_at difference (both directions) + Z vs +07:00 same instant

describe("updated_at 1 ms boundary and mixed offsets", () => {
  it("1 ms apart in UTC Z: local newer wins pushUpdate; remote newer wins pullUpdate (both tables)", () => {
    const t0 = "2026-11-14T01:00:00.500Z";
    const t1 = "2026-11-14T01:00:00.501Z";

    // Local newer by 1 ms → pushUpdate
    const pushPlan = reconcile(
      {
        local: {
          categories: [cat(C1, "Cafe mới", t1)],
          transactions: [txn(T1, C1, t1, { amount: 35000 })],
        },
        remote: {
          categories: [row(2, cat(C1, "Cafe cũ", t0))],
          transactions: [row(4, txn(T1, C1, t0, { amount: 28000 }))],
        },
      },
      { now: NOW },
    );
    expect(pushPlan.conflicts).toEqual([]);
    expect(pushPlan.categories.pullUpdate).toEqual([]);
    expect(pushPlan.transactions.pullUpdate).toEqual([]);
    expect(pushPlan.categories.pushUpdate).toEqual([
      { rowIndex: 2, record: cat(C1, "Cafe mới", t1) },
    ]);
    expect(pushPlan.transactions.pushUpdate).toEqual([
      { rowIndex: 4, record: txn(T1, C1, t1, { amount: 35000 }) },
    ]);

    // Remote newer by 1 ms → pullUpdate
    const pullPlan = reconcile(
      {
        local: {
          categories: [cat(C1, "Cafe cũ", t0)],
          transactions: [txn(T1, C1, t0, { amount: 28000 })],
        },
        remote: {
          categories: [row(2, cat(C1, "Cafe mới", t1))],
          transactions: [row(4, txn(T1, C1, t1, { amount: 35000 }))],
        },
      },
      { now: NOW },
    );
    expect(pullPlan.conflicts).toEqual([]);
    expect(pullPlan.categories.pushUpdate).toEqual([]);
    expect(pullPlan.transactions.pushUpdate).toEqual([]);
    expect(pullPlan.categories.pullUpdate).toEqual([cat(C1, "Cafe mới", t1)]);
    expect(pullPlan.transactions.pullUpdate).toEqual([
      txn(T1, C1, t1, { amount: 35000 }),
    ]);
  });

  it("1 ms apart across Z and +07:00 offsets resolves to exact chronological winner", () => {
    const zBase = "2026-11-14T01:00:00.500Z";
    const vnPlus1ms = "2026-11-14T08:00:00.501+07:00";

    // Local (+07:00) is 1 ms later than remote (Z)
    const localWins = reconcile(
      {
        local: {
          categories: [cat(C1, "Cafe", zBase)],
          transactions: [txn(T1, C1, vnPlus1ms, { amount: 40000 })],
        },
        remote: {
          categories: [row(2, cat(C1, "Cafe", zBase))],
          transactions: [row(3, txn(T1, C1, zBase, { amount: 28000 }))],
        },
      },
      { now: NOW },
    );
    expect(localWins.conflicts).toEqual([]);
    expect(localWins.transactions.pushUpdate).toHaveLength(1);
    expect(localWins.transactions.pushUpdate[0]?.record.amount).toBe(40000);

    // Remote (+07:00) is 1 ms later than local (Z)
    const remoteWins = reconcile(
      {
        local: {
          categories: [cat(C1, "Cafe", zBase)],
          transactions: [txn(T1, C1, zBase, { amount: 28000 })],
        },
        remote: {
          categories: [row(2, cat(C1, "Cafe", zBase))],
          transactions: [row(3, txn(T1, C1, vnPlus1ms, { amount: 40000 }))],
        },
      },
      { now: NOW },
    );
    expect(remoteWins.conflicts).toEqual([]);
    expect(remoteWins.transactions.pullUpdate).toHaveLength(1);
    expect(remoteWins.transactions.pullUpdate[0]?.amount).toBe(40000);
  });

  it("same instant in Z vs +07:00 with identical content produces empty plan and zero conflicts", () => {
    const updatedZ = "2026-11-14T01:00:00.123Z";
    const updatedVn = "2026-11-14T08:00:00.123+07:00";
    const occurredZ = "2026-11-14T01:56:00Z";
    const occurredVn = "2026-11-14T08:56:00+07:00";
    const deletedZ = "2026-11-14T02:00:00.000Z";
    const deletedVn = "2026-11-14T09:00:00+07:00";

    const plan = reconcile(
      {
        local: {
          categories: [cat(C1, "Cafe", updatedVn, { deletedAt: deletedVn })],
          transactions: [
            txn(T1, C1, updatedVn, {
              occurredAt: occurredVn,
              deletedAt: deletedVn,
            }),
          ],
        },
        remote: {
          categories: [
            row(2, cat(C1, "Cafe", updatedZ, { deletedAt: deletedZ })),
          ],
          transactions: [
            row(
              2,
              txn(T1, C1, updatedZ, {
                occurredAt: occurredZ,
                deletedAt: deletedZ,
              }),
            ),
          ],
        },
      },
      { now: NOW },
    );

    expect(isEmptyPlan(plan)).toBe(true);
    expect(plan.conflicts).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Case 5 (reconcile integration with decoded sheet rows)

describe("reconcile with decoded blank, A–D hand-entered, and id-only rows", () => {
  it("skips blank rows, reports A–D rows unrepaired, and repairs local-known id-only rows", () => {
    const localCat = cat(C1, "Ăn uống", "2026-11-14T01:00:00.000Z");
    const localTxn = txn(T1, C1, "2026-11-14T01:00:00.000Z");

    const catTab = decodeCategoryTab([
      encodeCategoryRow(localCat),
      [], // row 3: blank → skipped
      [C2], // row 4: id-only, unknown locally → malformed unrepaired
    ]);
    const txnTab = decodeTransactionTab([
      [], // row 2: blank → skipped
      ["14/11/2026 09:00", "Ăn uống", "bún bò", -45000], // row 3: A–D only → malformed unrepaired
      ["", "", "", "", T1], // row 4: id-only, known locally → malformed repaired via pushUpdate
      encodeTransactionRow(localTxn, { name: "Ăn uống", type: "expense" }), // row 5: valid duplicate of T1
    ]);

    // When a valid row ALSO carries T1 (row 5), reconcile keeps the valid row and only reports row 4.
    const planWithValidDup = reconcile(
      {
        local: { categories: [localCat], transactions: [localTxn] },
        remote: {
          categories: catTab.rows,
          transactions: txnTab.rows,
          malformed: [...catTab.malformed, ...txnTab.malformed],
        },
      },
      { now: NOW },
    );
    expect(planWithValidDup.transactions.pushUpdate).toEqual([]);
    expect(planWithValidDup.conflicts).toEqual([
      {
        reason: "MALFORMED_REMOTE_ROW",
        table: "transactions",
        id: null,
        rowIndex: 3,
        error: expect.stringContaining("machine columns E–L empty"),
        repaired: false,
      },
      {
        reason: "MALFORMED_REMOTE_ROW",
        table: "categories",
        id: C2,
        rowIndex: 4,
        error: expect.any(String),
        repaired: false,
      },
      {
        reason: "MALFORMED_REMOTE_ROW",
        table: "transactions",
        id: T1,
        rowIndex: 4,
        error: expect.any(String),
        repaired: false,
      },
    ]);

    // When only the id-only row exists for T1 on sheet, reconcile repairs row 4 via pushUpdate.
    const txnTabRepair = decodeTransactionTab([
      ["14/11/2026 09:00", "Ăn uống", "bún bò", -45000], // row 2
      ["", "", "", "", T1], // row 3: id-only
    ]);
    const repairPlan = reconcile(
      {
        local: { categories: [localCat], transactions: [localTxn] },
        remote: {
          categories: catTab.rows,
          transactions: txnTabRepair.rows,
          malformed: txnTabRepair.malformed,
        },
      },
      { now: NOW },
    );
    expect(repairPlan.transactions.pushUpdate).toEqual([
      { rowIndex: 3, record: localTxn },
    ]);
    expect(repairPlan.transactions.pushAppend).toEqual([]);
    expect(repairPlan.conflicts).toContainEqual(
      expect.objectContaining({
        reason: "MALFORMED_REMOTE_ROW",
        table: "transactions",
        id: T1,
        rowIndex: 3,
        repaired: true,
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// Case 6: Performance (5,000 transactions + 50 categories per side)

describe("reconcile performance", () => {
  it("reconciles 5,000 transactions + 50 categories per side (50% shared id, 1/3 differing updated_at) under threshold", () => {
    const catCount = 50;
    const txnCount = 5000;
    const catOverlapStart = 26; // local 1..50, remote 26..75 (25 shared)
    const txnOverlapStart = 2501; // local 1..5000, remote 2501..7500 (2500 shared)

    const tBase = "2026-11-14T01:00:00.000Z";
    const tLocalNew = "2026-11-14T01:00:05.000Z";
    const tRemoteNew = "2026-11-14T01:00:10.000Z";

    const localCats: CategoryRecord[] = [];
    for (let i = 1; i <= catCount; i++) {
      const sharedIdx = i - catOverlapStart;
      const diff = sharedIdx >= 0 && sharedIdx < 8;
      const u = diff && sharedIdx % 2 === 0 ? tLocalNew : tBase;
      localCats.push(cat(uid(i), `Danh mục ${i}`, u));
    }

    const remoteCats: RemoteRow<CategoryRecord>[] = [];
    for (let i = catOverlapStart; i < catOverlapStart + catCount; i++) {
      const sharedIdx = i - catOverlapStart;
      const diff = i <= catCount && sharedIdx < 8;
      const u = diff && sharedIdx % 2 === 1 ? tRemoteNew : tBase;
      remoteCats.push(
        row(
          i - catOverlapStart + 2,
          cat(
            uid(i),
            diff && sharedIdx % 2 === 1 ? `Danh mục R${i}` : `Danh mục ${i}`,
            u,
          ),
        ),
      );
    }

    const localTxns: TransactionRecord[] = [];
    for (let i = 1; i <= txnCount; i++) {
      const sharedIdx = i - txnOverlapStart;
      const diff = sharedIdx >= 0 && sharedIdx < 833;
      const u = diff && sharedIdx % 2 === 0 ? tLocalNew : tBase;
      localTxns.push(
        txn(uid(10_000 + i), uid(((i - 1) % catCount) + 1), u, {
          amount: diff && sharedIdx % 2 === 0 ? 50000 : 28000,
        }),
      );
    }

    const remoteTxns: RemoteRow<TransactionRecord>[] = [];
    for (let i = txnOverlapStart; i < txnOverlapStart + txnCount; i++) {
      const sharedIdx = i - txnOverlapStart;
      const diff = i <= txnCount && sharedIdx < 833;
      const u = diff && sharedIdx % 2 === 1 ? tRemoteNew : tBase;
      remoteTxns.push(
        row(
          i - txnOverlapStart + 2,
          txn(uid(10_000 + i), uid(((i - 1) % catCount) + 1), u, {
            amount: diff && sharedIdx % 2 === 1 ? 75000 : 28000,
          }),
        ),
      );
    }

    const input: ReconcileInput = {
      local: { categories: localCats, transactions: localTxns },
      remote: { categories: remoteCats, transactions: remoteTxns },
    };

    const startMs = performance.now();
    const plan = reconcile(input, { now: NOW });
    const elapsedMs = performance.now() - startMs;

    const thresholdMs = Number(process.env.RECONCILE_PERF_MS) || 300;

    expect(plan.categories.pushAppend).toHaveLength(25);
    expect(plan.categories.pullInsert).toHaveLength(25);
    expect(plan.categories.pushUpdate).toHaveLength(4);
    expect(plan.categories.pullUpdate).toHaveLength(4);
    expect(plan.transactions.pushAppend).toHaveLength(2500);
    expect(plan.transactions.pullInsert).toHaveLength(2500);
    expect(plan.transactions.pushUpdate).toHaveLength(417);
    expect(plan.transactions.pullUpdate).toHaveLength(416);
    expect(plan.conflicts).toEqual([]);
    expect(elapsedMs).toBeLessThan(thresholdMs);
  });
});

// ---------------------------------------------------------------------------
// Case 7: Idempotency via simple plan-applier helper

interface WorldState {
  local: {
    categories: CategoryRecord[];
    transactions: TransactionRecord[];
  };
  remote: {
    categories: RemoteRow<CategoryRecord>[];
    transactions: RemoteRow<TransactionRecord>[];
    malformed: MalformedRemoteRow[];
  };
}

function applyPlan(state: WorldState, plan: SyncPlan): WorldState {
  const localCats = new Map(state.local.categories.map((c) => [c.id, c]));
  const localTxns = new Map(state.local.transactions.map((t) => [t.id, t]));
  for (const w of orderedLocalWrites(plan)) {
    if (w.table === "categories") localCats.set(w.record.id, w.record);
    else if (w.table === "transactions") localTxns.set(w.record.id, w.record);
  }

  const applyTableRemote = <T>(
    rows: readonly RemoteRow<T>[],
    tablePlan: {
      pushUpdate: { rowIndex: number; record: T }[];
      pushAppend: T[];
    },
  ): { nextRows: RemoteRow<T>[]; repairedRows: Set<number> } => {
    const byRowIndex = new Map(rows.map((r) => [r.rowIndex, r]));
    let maxRowIndex = rows.reduce((m, r) => Math.max(m, r.rowIndex), 1);
    const repairedRows = new Set<number>();

    for (const u of tablePlan.pushUpdate) {
      byRowIndex.set(u.rowIndex, { rowIndex: u.rowIndex, record: u.record });
      repairedRows.add(u.rowIndex);
      if (u.rowIndex > maxRowIndex) maxRowIndex = u.rowIndex;
    }
    for (const rec of tablePlan.pushAppend) {
      maxRowIndex += 1;
      byRowIndex.set(maxRowIndex, { rowIndex: maxRowIndex, record: rec });
    }
    return {
      nextRows: [...byRowIndex.values()].sort(
        (a, b) => a.rowIndex - b.rowIndex,
      ),
      repairedRows,
    };
  };

  const nextCats = applyTableRemote(state.remote.categories, plan.categories);
  const nextTxns = applyTableRemote(
    state.remote.transactions,
    plan.transactions,
  );
  const nextMalformed = state.remote.malformed.filter((m) =>
    m.table === "categories"
      ? !nextCats.repairedRows.has(m.rowIndex)
      : !nextTxns.repairedRows.has(m.rowIndex),
  );

  return {
    local: {
      categories: [...localCats.values()],
      transactions: [...localTxns.values()],
    },
    remote: {
      categories: nextCats.nextRows,
      transactions: nextTxns.nextRows,
      malformed: nextMalformed,
    },
  };
}

describe("reconcile idempotency", () => {
  it("re-running reconcile after applying a plan with inserts, updates, deletes, ties, and repaired malformed rows yields an empty plan", () => {
    const t1 = "2026-11-14T01:00:01.000Z";
    const t2 = "2026-11-14T01:00:02.000Z";
    const t3 = "2026-11-14T01:00:03.000Z";

    const initial: WorldState = {
      local: {
        categories: [cat(C1, "Ăn uống", t1), cat(C2, "Đi lại", t2)],
        transactions: [
          txn(T1, C1, t2, { amount: 30000 }),
          txn(T2, C2, t1, { amount: 15000, note: "cũ" }),
        ],
      },
      remote: {
        categories: [
          row(2, cat(C1, "Ăn uống", t1)),
          row(3, cat(C3, "Giải trí", t2, { type: "expense" })),
        ],
        transactions: [
          row(2, txn(T1, C1, t2, { amount: 35000 })), // tie, remote wins
          row(3, txn(T2, C2, t3, { deletedAt: t3, note: "đã xoá" })), // remote delete newer
        ],
        malformed: [
          // C2 has malformed row at rowIndex 4 on sheet, repaired from local
          { table: "categories", rowIndex: 4, id: C2, error: "type: empty" },
        ],
      },
    };

    const plan1 = reconcile(initial, { now: NOW });
    expect(isEmptyPlan(plan1)).toBe(false);

    const converged = applyPlan(initial, plan1);
    const plan2 = reconcile(converged, { now: NOW2 });

    expect(isEmptyPlan(plan2)).toBe(true);
    expect(summarizePlan(plan2)).toEqual({
      pulled: 0,
      pushed: 0,
      conflicts: 0,
    });
    expect(plan2.conflicts).toEqual([]);
  });

  it("re-running reconcile after applying category merge, rename, transaction repointing, and mixed-offset timestamps yields an empty plan", () => {
    const tZ = "2026-11-14T01:00:01.000Z";
    const tVn = "2026-11-14T08:00:02.000+07:00";

    const initial: WorldState = {
      local: {
        categories: [
          cat(C2, "Cafe", tZ, { type: "expense" }),
          cat(C3, "Cafe", tVn, { type: "income" }),
        ],
        transactions: [txn(T1, C2, tZ), txn(T2, C3, tVn)],
      },
      remote: {
        categories: [row(2, cat(C1, "cafe", tVn, { type: "expense" }))],
        transactions: [],
        malformed: [],
      },
    };

    const plan1 = reconcile(initial, { now: NOW });
    expect(plan1.conflicts.map((c) => c.reason).sort()).toEqual([
      "DUPLICATE_CATEGORY_NAME_MERGED",
      "DUPLICATE_CATEGORY_NAME_RENAMED",
    ]);

    const converged = applyPlan(initial, plan1);
    // Live local category name keys must now be unique before round 2.
    const liveKeys = converged.local.categories
      .filter((c) => c.deletedAt === null)
      .map((c) => categoryNameKey(c.name));
    expect(new Set(liveKeys).size).toBe(liveKeys.length);

    const plan2 = reconcile(converged, { now: NOW2 });
    expect(isEmptyPlan(plan2)).toBe(true);
    expect(summarizePlan(plan2)).toEqual({
      pulled: 0,
      pushed: 0,
      conflicts: 0,
    });
    expect(plan2.conflicts).toEqual([]);
  });
});
