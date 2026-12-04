/**
 * The plain LWW tables (`loans`, `loan_entries`, ADR 19; `jars`,
 * `jar_categories`, `jar_entries`, `income_rules`, `jar_overrides`,
 * ADR 20) in reconcile + sheet writes: LWW per row,
 * soft delete, no fixups, no FK, malformed rows repaired when the id is
 * known locally. Same table of cases run for every table.
 */
import { describe, expect, it } from "vitest";
import {
  jarAllocationEntryId,
  jarCategoryId,
  jarOverrideId,
} from "../domain/ids";
import {
  buildDisplayLookup,
  encodeLoanEntryRow,
  encodeLoanRow,
  type IncomeRuleRecord,
  type JarCategoryRecord,
  type JarEntryRecord,
  type JarOverrideRecord,
  type JarRecord,
  type LoanEntryRecord,
  type LoanRecord,
  LWW_TABLES,
  type LwwRecords,
  type LwwTableKey,
} from "./lww-tables";
import {
  isEmptyPlan,
  type MalformedRemoteRow,
  orderedLocalWrites,
  type RemoteRow,
  reconcile,
  type SyncPlan,
  summarizePlan,
} from "./reconcile";
import { blankRow, buildSheetWrites, rowRange } from "./sheet-writes";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** t(n) = 2026-11-18T01:00:0n.000Z */
const t = (n: number) =>
  new Date(Date.UTC(2026, 10, 18, 1, 0, n)).toISOString();
const NOW = "2026-11-19T00:00:00.000Z";

const loan = (
  rid: string,
  u: string,
  over: Partial<LoanRecord> = {},
): LoanRecord => ({
  id: rid,
  direction: "lend",
  person: "Tuấn",
  note: null,
  dueDate: null,
  updatedAt: u,
  deletedAt: null,
  origin: "web",
  ...over,
});
const entry = (
  rid: string,
  u: string,
  over: Partial<LoanEntryRecord> = {},
): LoanEntryRecord => ({
  id: rid,
  loanId: id(1),
  kind: "principal",
  amount: 1_000_000,
  occurredAt: "2026-11-18T09:00:00+07:00",
  note: null,
  updatedAt: u,
  deletedAt: null,
  origin: "web",
  ...over,
});

const jar = (
  rid: string,
  u: string,
  over: Partial<JarRecord> = {},
): JarRecord => ({
  id: rid,
  name: "Thiết yếu",
  icon: null,
  color: null,
  kind: "spend",
  parentId: null,
  startDate: "2026-12-01",
  target: null,
  deadline: null,
  feedBps: null,
  status: "active",
  sortOrder: 0,
  updatedAt: u,
  deletedAt: null,
  origin: "web",
  ...over,
});
const jarCat = (
  rid: string,
  u: string,
  over: Partial<JarCategoryRecord> = {},
): JarCategoryRecord => ({
  id: rid,
  categoryId: id(50),
  jarId: id(1),
  updatedAt: u,
  deletedAt: null,
  origin: "web",
  ...over,
});
const jarEntry = (
  rid: string,
  u: string,
  over: Partial<JarEntryRecord> = {},
): JarEntryRecord => ({
  id: rid,
  jarId: id(1),
  kind: "allocate",
  amount: 1_000_000,
  occurredAt: "2026-12-05T09:00:00+07:00",
  sourceTxId: id(60),
  transferGroup: null,
  note: null,
  updatedAt: u,
  deletedAt: null,
  origin: "web",
  ...over,
});
const rule = (
  rid: string,
  u: string,
  over: Partial<IncomeRuleRecord> = {},
): IncomeRuleRecord => ({
  id: rid,
  name: "Lương IT",
  categoryIds: [id(51)],
  lines: [
    { jarId: id(1), kind: "fixed", value: 4_500_000 },
    { jarId: id(2), kind: "remainder" },
  ],
  autoApply: false,
  sortOrder: 0,
  updatedAt: u,
  deletedAt: null,
  origin: "web",
  ...over,
});
const override = (
  rid: string,
  u: string,
  over: Partial<JarOverrideRecord> = {},
): JarOverrideRecord => ({
  id: rid,
  transactionId: id(70),
  jarId: id(1),
  updatedAt: u,
  deletedAt: null,
  origin: "web",
  ...over,
});

type Make<K extends LwwTableKey> = (
  rid: string,
  u: string,
  variant: number,
) => LwwRecords[K];

/** variant changes a content field so two versions differ. */
const makers: { [K in Exclude<LwwTableKey, "checkpoints">]: Make<K> } = {
  loans: (rid, u, v) => loan(rid, u, { person: `Người ${v}` }),
  loanEntries: (rid, u, v) => entry(rid, u, { amount: 1_000 * v }),
  jars: (rid, u, v) => jar(rid, u, { name: `Hũ ${v}` }),
  jarCategories: (rid, u, v) => jarCat(rid, u, { jarId: id(v) }),
  jarEntries: (rid, u, v) => jarEntry(rid, u, { amount: 1_000 * v }),
  incomeRules: (rid, u, v) =>
    rule(rid, u, {
      lines: [
        { jarId: id(1), kind: "percent", value: 100 * v },
        { jarId: id(2), kind: "remainder" },
      ],
    }),
  jarOverrides: (rid, u, v) => override(rid, u, { jarId: id(v) }),
  investments: (rid, u, v) => ({
    id: rid,
    asset: "gold",
    product: "ring",
    provider: "phuquy",
    name: `Vàng ${v}`,
    note: null,
    sortOrder: 0,
    updatedAt: u,
    deletedAt: null,
    origin: "web",
  }),
  investmentEntries: (rid, u, v) => ({
    id: rid,
    investmentId: id(1),
    kind: "buy",
    qtyMilli: 1_000 * v,
    amount: 8_000_000,
    occurredAt: "2026-12-01T09:00:00+07:00",
    note: null,
    updatedAt: u,
    deletedAt: null,
    origin: "web",
  }),
  // reconcile does not check the deterministic id (the codec does)
  assetPrices: (rid, u, v) => ({
    id: rid,
    provider: "phuquy",
    product: "ring",
    date: "2026-12-01",
    buy: 8_000_000 + v,
    sell: 8_400_000,
    fetchedAt: "2026-12-01T03:00:00.000Z",
    updatedAt: u,
    deletedAt: null,
    origin: "web",
  }),
  jarBills: (rid, u, v) => ({
    id: rid,
    jarId: id(1),
    name: `Khoản ${v}`,
    amount: 1_000 * v,
    dueDay: 5,
    categoryId: null,
    startMonth: "2026-12",
    endMonth: null,
    sortOrder: 0,
    updatedAt: u,
    deletedAt: null,
    origin: "web",
  }),
  jarBillMarks: (rid, u, v) => ({
    id: rid,
    billId: id(v),
    month: "2026-12",
    kind: "skip",
    transactionId: null,
    updatedAt: u,
    deletedAt: null,
    origin: "web",
  }),
  goalCycleMarks: (rid, u, v) => ({
    id: rid,
    jarId: id(v),
    cycleStart: "2026-12-01",
    cycleDeadline: "2027-03-01",
    kind: "skip",
    updatedAt: u,
    deletedAt: null,
    origin: "web",
  }),
};

function plan<K extends LwwTableKey>(
  key: K,
  local: LwwRecords[K][],
  remote: RemoteRow<LwwRecords[K]>[],
  malformed: MalformedRemoteRow[] = [],
): SyncPlan {
  return reconcile(
    {
      local: { categories: [], transactions: [], [key]: local },
      remote: { categories: [], transactions: [], [key]: remote, malformed },
    },
    { now: NOW },
  );
}
const row = <T>(rowIndex: number, record: T): RemoteRow<T> => ({
  rowIndex,
  record,
});

function suite<K extends Exclude<LwwTableKey, "checkpoints">>(key: K) {
  const make = makers[key] as Make<K>;
  const table = LWW_TABLES[key].table;
  const A = id(100);
  const tp = (p: SyncPlan) => p[key];

  describe(`reconcile: ${table}`, () => {
    it("local only → pushAppend; remote only → pullInsert", () => {
      const L = make(A, t(1), 1);
      expect(tp(plan(key, [L], []))).toEqual({
        pushAppend: [L],
        pushUpdate: [],
        pullInsert: [],
        pullUpdate: [],
      });
      const p = plan(key, [], [row(2, L)]);
      expect(tp(p).pullInsert).toEqual([L]);
      expect(orderedLocalWrites(p)).toEqual([
        { table, op: "insert", record: L },
      ]);
    });

    it("same row edited on both: later updated_at wins on both sides", () => {
      const L = make(A, t(2), 1);
      const R = make(A, t(1), 2);
      expect(tp(plan(key, [L], [row(5, R)])).pushUpdate).toEqual([
        { rowIndex: 5, record: L },
      ]);
      const p = plan(key, [R], [row(5, L)]);
      expect(tp(p).pullUpdate).toEqual([L]);
      expect(tp(p).pushUpdate).toEqual([]);
    });

    it("delete vs edit: the later one wins (tombstone or revival)", () => {
      const edited = make(A, t(2), 2);
      const deleted = { ...make(A, t(3), 1), deletedAt: t(3) };
      // remote delete is later than the local edit → local gets the tombstone
      expect(tp(plan(key, [edited], [row(2, deleted)])).pullUpdate).toEqual([
        deleted,
      ]);
      // local edit later than remote delete → revived on the sheet
      const later = make(A, t(4), 3);
      expect(tp(plan(key, [later], [row(2, deleted)])).pushUpdate).toEqual([
        { rowIndex: 2, record: later },
      ]);
    });

    it("equal → nothing; tie with different content → remote + TIE conflict", () => {
      const L = make(A, t(1), 1);
      const p0 = plan(key, [L], [row(2, L)]);
      expect(isEmptyPlan(p0)).toBe(true);
      expect(p0.conflicts).toEqual([]);
      const R = make(A, t(1), 2);
      const p = plan(key, [L], [row(2, R)]);
      expect(tp(p).pullUpdate).toEqual([R]);
      expect(p.conflicts).toEqual([
        { reason: "TIE_DIFFERENT_CONTENT", table, id: A, rowIndex: 2 },
      ]);
    });

    it("malformed row: reported, never blocks the rest; repaired when the id is local", () => {
      const L = make(A, t(1), 1);
      const other = make(id(101), t(1), 1);
      const m = (rid: string | null, rowIndex: number): MalformedRemoteRow => ({
        table,
        rowIndex,
        id: rid,
        error: "amount: must be > 0",
      });
      const p = plan(
        key,
        [L],
        [row(4, other)],
        [m(A, 3), m(id(102), 5), m(null, 6)],
      );
      expect(tp(p).pushUpdate).toEqual([{ rowIndex: 3, record: L }]);
      expect(tp(p).pullInsert).toEqual([other]);
      expect(
        p.conflicts.map((c) => [
          c.reason,
          c.reason === "MALFORMED_REMOTE_ROW" && c.repaired,
        ]),
      ).toEqual([
        ["MALFORMED_REMOTE_ROW", true],
        ["MALFORMED_REMOTE_ROW", false],
        ["MALFORMED_REMOTE_ROW", false],
      ]);
    });

    it("duplicate ids on the sheet: newest kept, stale row blanked", () => {
      const old = make(A, t(1), 1);
      const nu = make(A, t(2), 2);
      const p = plan(key, [nu], [row(2, old), row(7, nu)]);
      expect(p.conflicts).toEqual([
        {
          reason: "DUPLICATE_REMOTE_ID",
          table,
          id: A,
          keptRowIndex: 7,
          staleRowIndex: 2,
        },
      ]);
      const sw = buildSheetWrites(p, new Map());
      expect(sw.updates).toEqual([
        { range: rowRange(table, 2), values: [blankRow(table)] },
      ]);
      expect(blankRow(table)).toHaveLength(LWW_TABLES[key].tab.header.length);
    });

    it("no FK: rows referencing unknown parents are synced as is", () => {
      const p = plan(key, [], [row(2, make(A, t(1), 1))]);
      expect(summarizePlan(p)).toEqual({ pulled: 1, pushed: 0, conflicts: 0 });
      expect(p.localFixups).toEqual([]);
    });
  });
}

suite("loans");
suite("loanEntries");
suite("jars");
suite("jarCategories");
suite("jarEntries");
suite("incomeRules");
suite("jarOverrides");
suite("investments");
suite("investmentEntries");
suite("assetPrices");
suite("jarBills");
suite("jarBillMarks");
suite("goalCycleMarks");

describe("jar tables: deterministic ids (ADR 20) merge by LWW, never duplicate", () => {
  it("jar_categories: two devices assign the same category to different jars → one id, later wins", () => {
    const rid = jarCategoryId(id(50));
    const web = jarCat(rid, t(1), { jarId: id(1), origin: "web" });
    const android = jarCat(rid, t(2), { jarId: id(2), origin: "android" });
    // web pushed first; android has its own assignment of the same category
    const p = plan("jarCategories", [android], [row(2, web)]);
    expect(p.jarCategories).toEqual({
      pushAppend: [],
      pushUpdate: [{ rowIndex: 2, record: android }],
      pullInsert: [],
      pullUpdate: [],
    });
    // the other way round: web pulls android's newer assignment
    const q = plan("jarCategories", [web], [row(2, android)]);
    expect(q.jarCategories.pullUpdate).toEqual([android]);
    expect(q.jarCategories.pushAppend).toEqual([]);
  });

  it("jar_entries: two devices split the same income → same allocate ids, one row each", () => {
    const income = id(60);
    const a1 = jarAllocationEntryId(income, id(1));
    const a2 = jarAllocationEntryId(income, id(2));
    const w1 = jarEntry(a1, t(1), { jarId: id(1), amount: 600_000 });
    const w2 = jarEntry(a2, t(1), { jarId: id(2), amount: 400_000 });
    const android = [
      jarEntry(a1, t(3), { jarId: id(1), amount: 700_000, origin: "android" }),
      jarEntry(a2, t(3), { jarId: id(2), amount: 300_000, origin: "android" }),
    ];
    const p = plan("jarEntries", android, [row(2, w1), row(3, w2)]);
    expect(p.jarEntries.pushAppend).toEqual([]);
    expect(p.jarEntries.pushUpdate).toEqual([
      { rowIndex: 2, record: android[0] },
      { rowIndex: 3, record: android[1] },
    ]);
    expect(p.conflicts).toEqual([]);
  });

  it("jar_overrides: same transaction overridden on both → one id, tie keeps remote", () => {
    const rid = jarOverrideId(id(70));
    const L = override(rid, t(1), { jarId: id(1) });
    const R = override(rid, t(1), { jarId: id(2), origin: "android" });
    const p = plan("jarOverrides", [L], [row(4, R)]);
    expect(p.jarOverrides.pullUpdate).toEqual([R]);
    expect(p.conflicts).toEqual([
      {
        reason: "TIE_DIFFERENT_CONTENT",
        table: "jar_overrides",
        id: rid,
        rowIndex: 4,
      },
    ]);
  });

  it("income_rules: lines compared by content (same lines, new array) → nothing to do", () => {
    const L = rule(id(80), t(1));
    const R = rule(id(80), t(1), { lines: L.lines.map((l) => ({ ...l })) });
    expect(isEmptyPlan(plan("incomeRules", [L], [row(2, R)]))).toBe(true);
  });
});

describe("sheet writes of the plain LWW tables", () => {
  it("appends / updates are encoded with the display lookup", () => {
    const L = loan(id(1), t(2));
    const E = entry(id(2), t(1));
    const p = reconcile(
      {
        local: {
          categories: [],
          transactions: [],
          loans: [L],
          loanEntries: [E],
        },
        remote: {
          categories: [],
          transactions: [],
          loans: [row(2, loan(id(1), t(1)))],
        },
      },
      { now: NOW },
    );
    const lookup = buildDisplayLookup({ loans: [L], loanEntries: [E] });
    const sw = buildSheetWrites(p, new Map(), lookup);
    expect(sw.updates).toEqual([
      { range: "loans!A2:K2", values: [encodeLoanRow(L, lookup)] },
    ]);
    expect(sw.updates[0]?.values[0]?.slice(0, 3)).toEqual([
      "Tuấn",
      "Cho mượn",
      1_000_000,
    ]);
    expect(sw.appendLww.loanEntries).toEqual([
      [
        "Tuấn",
        "Cho mượn",
        1_000_000,
        ...LWW_TABLES.loanEntries.encode(E, lookup).slice(3),
      ],
    ]);
    expect(sw.appendLww.jars).toEqual([]);
  });

  it("untouched rows are never written, even when their display would change", () => {
    const L = loan(id(1), t(1));
    const E1 = entry(id(2), t(1));
    const E2 = entry(id(3), t(2), { kind: "repayment", amount: 400_000 });
    // the loan row on the sheet = local; only a new entry is pushed
    const p = reconcile(
      {
        local: {
          categories: [],
          transactions: [],
          loans: [L],
          loanEntries: [E1, E2],
        },
        remote: {
          categories: [],
          transactions: [],
          loans: [row(2, L)],
          loanEntries: [row(2, E1)],
        },
      },
      { now: NOW },
    );
    const lookup = buildDisplayLookup({ loans: [L], loanEntries: [E1, E2] });
    const sw = buildSheetWrites(p, new Map(), lookup);
    // no update of the loan row ("Còn nợ" stays stale until it is written)
    expect(sw.updates).toEqual([]);
    expect(sw.appendLww.loanEntries).toEqual([encodeLoanEntryRow(E2, lookup)]);
    expect(summarizePlan(p)).toEqual({ pulled: 0, pushed: 1, conflicts: 0 });
  });
});
