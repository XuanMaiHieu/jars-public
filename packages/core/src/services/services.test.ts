import * as schema from "@jars/db";
import { categories, transactions } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { JarsError, type JarsErrorCode } from "../domain/errors";
import { createServices } from "./index";

let db: JarsDb;
let seq: number;
let clock: number;
let origin: "web" | "android" | "import";
let svc: ReturnType<typeof createServices>;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function makeServices() {
  return createServices(db, {
    origin,
    now: () => new Date(Date.UTC(2026, 10, 15, 0, 0, 0, clock++)).toISOString(),
    newId: () => uuid(++seq),
  });
}

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  clock = 0;
  origin = "android";
  svc = makeServices();
});

function expectCode(fn: () => unknown, code: JarsErrorCode) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(JarsError);
    expect((e as JarsError).code).toBe(code);
    return;
  }
  throw new Error(`expected JarsError ${code}, nothing thrown`);
}

const rowCounts = () => ({
  categories: db.select().from(categories).all().length,
  transactions: db.select().from(transactions).all().length,
});

const mkExpense = (name = "Ăn uống") =>
  svc.categories.create({ name, type: "expense" });
const mkIncome = (name = "Lương") =>
  svc.categories.create({ name, type: "income" });

describe("categories", () => {
  it("creates with generated id, normalized name, updated_at and origin", () => {
    const c = svc.categories.create({ name: "  Cafe ", type: "expense" });
    expect(c).toMatchObject({
      id: uuid(1),
      name: "Cafe",
      type: "expense",
      icon: null,
      color: null,
      sortOrder: 0,
      deletedAt: null,
      origin: "android",
      updatedAt: "2026-11-15T00:00:00.000Z",
    });
  });

  it("assigns the next sort_order within the type", () => {
    mkExpense("A");
    const b = mkExpense("B");
    const inc = mkIncome("I");
    expect(b.sortOrder).toBe(1);
    expect(inc.sortOrder).toBe(0);
  });

  it("lists ordered by type, sort_order, name; hides deleted unless asked", () => {
    svc.categories.create({ name: "Z", type: "expense", sortOrder: 0 });
    svc.categories.create({ name: "B", type: "expense", sortOrder: 1 });
    svc.categories.create({ name: "A", type: "expense", sortOrder: 1 });
    const gone = svc.categories.create({ name: "Gone", type: "income" });
    svc.categories.create({ name: "Salary", type: "income" });
    svc.categories.softDelete(gone.id);
    expect(svc.categories.list().map((c) => c.name)).toEqual([
      "Z",
      "A",
      "B",
      "Salary",
    ]);
    expect(
      svc.categories.list({ includeDeleted: true }).map((c) => c.name),
    ).toEqual(["Z", "A", "B", "Gone", "Salary"]);
  });

  it.each([
    ["same case", "Cafe"],
    ["different case", "CAFE"],
    ["surrounding whitespace", "  cafe  "],
  ])("rejects duplicate name (%s)", (_l, name) => {
    svc.categories.create({ name: "Cafe", type: "expense" });
    expectCode(
      () => svc.categories.create({ name, type: "income" }),
      "DUPLICATE_NAME",
    );
  });

  it("treats NFD and NFC forms as duplicates", () => {
    svc.categories.create({
      name: "Ăn uống".normalize("NFC"),
      type: "expense",
    });
    expectCode(
      () =>
        svc.categories.create({
          name: "ăn uống".normalize("NFD"),
          type: "expense",
        }),
      "DUPLICATE_NAME",
    );
  });

  it("allows reusing the name of a soft-deleted category", () => {
    const a = mkExpense("Cafe");
    svc.categories.softDelete(a.id);
    expect(mkExpense("cafe").name).toBe("cafe");
  });

  it("update: renames, bumps updated_at/origin, ignores self in dup check", () => {
    const c = mkExpense("Cafe");
    origin = "web";
    svc = makeServices();
    const same = svc.categories.update(c.id, { name: "CAFE" });
    expect(same.name).toBe("CAFE");
    expect(same.origin).toBe("web");
    expect(same.updatedAt > c.updatedAt).toBe(true);
    const other = mkExpense("Taxi");
    expectCode(
      () => svc.categories.update(other.id, { name: " cafe" }),
      "DUPLICATE_NAME",
    );
  });

  it("update: icon/color/sortOrder patch, absent keys stay", () => {
    const c = svc.categories.create({
      name: "X",
      type: "expense",
      icon: "food",
      color: "#AABBCC",
    });
    const u = svc.categories.update(c.id, { sortOrder: 5 });
    expect(u).toMatchObject({ icon: "food", color: "#AABBCC", sortOrder: 5 });
  });

  it("type lock: cannot change type when it has live transactions (FR-13)", () => {
    const c = mkExpense();
    svc.transactions.create({
      occurredAt: "2026-11-01T10:00:00+07:00",
      categoryId: c.id,
      amount: 1000,
    });
    expectCode(
      () => svc.categories.update(c.id, { type: "income" }),
      "CATEGORY_TYPE_LOCKED",
    );
    // same type is fine
    expect(svc.categories.update(c.id, { type: "expense" }).type).toBe(
      "expense",
    );
  });

  it("type change allowed when only deleted transactions or none exist", () => {
    const c = mkExpense();
    expect(svc.categories.update(c.id, { type: "income" }).type).toBe("income");
    const t = svc.transactions.create({
      occurredAt: "2026-11-01T10:00:00+07:00",
      categoryId: c.id,
      amount: 1000,
    });
    svc.transactions.softDelete(t.id);
    expect(svc.categories.update(c.id, { type: "expense" }).type).toBe(
      "expense",
    );
  });

  it("soft delete sets deleted_at/updated_at/origin and keeps the row", () => {
    const c = mkExpense();
    origin = "web";
    svc = makeServices();
    svc.categories.softDelete(c.id);
    const row = db.select().from(categories).all()[0];
    expect(row?.deletedAt).not.toBeNull();
    expect(row?.updatedAt).toBe(row?.deletedAt);
    expect(row?.origin).toBe("web");
    expect(rowCounts().categories).toBe(1);
  });

  it("update/delete of missing or deleted category -> NOT_FOUND", () => {
    expectCode(
      () => svc.categories.update(uuid(99), { sortOrder: 1 }),
      "NOT_FOUND",
    );
    expectCode(() => svc.categories.softDelete(uuid(99)), "NOT_FOUND");
    const c = mkExpense();
    svc.categories.softDelete(c.id);
    expectCode(
      () => svc.categories.update(c.id, { sortOrder: 1 }),
      "NOT_FOUND",
    );
    expectCode(() => svc.categories.softDelete(c.id), "NOT_FOUND");
  });

  it("validation: empty name, bad type, bad color, too-long name", () => {
    expectCode(
      () => svc.categories.create({ name: "  ", type: "expense" }),
      "VALIDATION",
    );
    expectCode(
      () => svc.categories.create({ name: "x", type: "other" }),
      "VALIDATION",
    );
    expectCode(
      () => svc.categories.create({ name: "x", type: "expense", color: "red" }),
      "VALIDATION",
    );
    expectCode(
      () => svc.categories.create({ name: "x".repeat(41), type: "expense" }),
      "VALIDATION",
    );
    expect(rowCounts().categories).toBe(0);
  });
});

describe("transactions", () => {
  it("creates with id, note normalization, updated_at and origin", () => {
    const c = mkExpense();
    const t = svc.transactions.create({
      occurredAt: "2026-11-14T08:56:00+07:00",
      categoryId: c.id,
      amount: 45000,
      note: "  phở  ",
    });
    expect(t).toMatchObject({
      id: uuid(2),
      occurredAt: "2026-11-14T08:56:00+07:00",
      categoryId: c.id,
      amount: 45000,
      note: "phở",
      deletedAt: null,
      origin: "android",
    });
    expect(t.updatedAt).toMatch(/^2026-11-15T00:00:00\.\d{3}Z$/);
    expect(svc.transactions.get(t.id)).toEqual(t);
  });

  it("empty/missing note is stored as null", () => {
    const c = mkExpense();
    const base = {
      occurredAt: "2026-11-14T08:56:00+07:00",
      categoryId: c.id,
      amount: 1,
    };
    expect(svc.transactions.create({ ...base, note: "  " }).note).toBeNull();
    expect(svc.transactions.create(base).note).toBeNull();
  });

  it("stores occurredAt with Z or other offsets normalized to +07:00", () => {
    const c = mkExpense();
    const mk = (occurredAt: string) =>
      svc.transactions.create({ occurredAt, categoryId: c.id, amount: 1 })
        .occurredAt;
    expect(mk("2026-11-14T01:56:00Z")).toBe("2026-11-14T08:56:00+07:00");
    expect(mk("2026-11-14T01:56:00.123Z")).toBe("2026-11-14T08:56:00+07:00");
    expect(mk("2026-11-13T20:56:00-05:00")).toBe("2026-11-14T08:56:00+07:00");
    const raw = db.select().from(transactions).all();
    expect(raw.every((r) => r.occurredAt.endsWith("+07:00"))).toBe(true);
  });

  it("validation: amount 0, negative, 1.5, NaN, string; bad date; bad uuid", () => {
    const c = mkExpense();
    const ok = { occurredAt: "2026-11-14T08:56:00+07:00", categoryId: c.id };
    for (const amount of [
      0,
      -5,
      1.5,
      Number.NaN,
      "100",
      Number.MAX_SAFE_INTEGER + 2,
    ]) {
      expectCode(
        () => svc.transactions.create({ ...ok, amount }),
        "VALIDATION",
      );
    }
    expectCode(
      () =>
        svc.transactions.create({ ...ok, amount: 1, occurredAt: "2026-11-14" }),
      "VALIDATION",
    );
    expectCode(
      () => svc.transactions.create({ ...ok, amount: 1, categoryId: "nope" }),
      "VALIDATION",
    );
    expectCode(
      () =>
        svc.transactions.create({ ...ok, amount: 1, note: "x".repeat(501) }),
      "VALIDATION",
    );
    expect(rowCounts().transactions).toBe(0);
  });

  it("create with unknown or deleted category -> NOT_FOUND", () => {
    const base = { occurredAt: "2026-11-14T08:56:00+07:00", amount: 1 };
    expectCode(
      () => svc.transactions.create({ ...base, categoryId: uuid(77) }),
      "NOT_FOUND",
    );
    const c = mkExpense();
    svc.categories.softDelete(c.id);
    expectCode(
      () => svc.transactions.create({ ...base, categoryId: c.id }),
      "NOT_FOUND",
    );
    expect(rowCounts().transactions).toBe(0);
  });

  it("month boundaries use VN time", () => {
    const c = mkExpense();
    const mk = (occurredAt: string, amount: number) =>
      svc.transactions.create({ occurredAt, categoryId: c.id, amount });
    const oct = mk("2026-10-31T23:30:00+07:00", 1);
    const nov = mk("2026-11-01T00:00:00+07:00", 2);
    const octStart = mk("2026-10-01T00:00:00+07:00", 4);
    // 2026-10-31T16:59:59Z == 2026-10-31T23:59:59+07:00 -> October
    const octEnd = mk("2026-10-31T16:59:59Z", 8);
    // 2026-10-31T17:00:00Z == 2026-11-01T00:00:00+07:00 -> November
    const novStartZ = mk("2026-10-31T17:00:00Z", 16);
    const ids = (m: string) => svc.transactions.listByMonth(m).map((t) => t.id);
    expect(ids("2026-10").sort()).toEqual(
      [oct.id, octStart.id, octEnd.id].sort(),
    );
    expect(ids("2026-11").sort()).toEqual([nov.id, novStartZ.id].sort());
    expect(svc.transactions.monthSummary("2026-10").expense).toBe(13);
    expect(svc.transactions.monthSummary("2026-11").expense).toBe(18);
    expect(ids("2026-12")).toEqual([]);
  });

  it("lists newest first, then by updated_at desc; joins category fields", () => {
    const c = svc.categories.create({
      name: "Ăn",
      type: "expense",
      icon: "food",
      color: "#112233",
    });
    const mk = (occurredAt: string) =>
      svc.transactions.create({ occurredAt, categoryId: c.id, amount: 1 });
    const a = mk("2026-11-02T10:00:00+07:00");
    const b = mk("2026-11-05T10:00:00+07:00");
    const sameTimeOlder = mk("2026-11-03T10:00:00+07:00");
    const sameTimeNewer = mk("2026-11-03T10:00:00+07:00");
    const list = svc.transactions.listByMonth("2026-11");
    expect(list.map((t) => t.id)).toEqual([
      b.id,
      sameTimeNewer.id,
      sameTimeOlder.id,
      a.id,
    ]);
    expect(list[0]?.category).toEqual({
      name: "Ăn",
      type: "expense",
      icon: "food",
      color: "#112233",
    });
  });

  it("soft-deleted category: old rows still listed with its name (FR-12)", () => {
    const c = mkExpense("Cafe");
    const t = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 10,
    });
    svc.categories.softDelete(c.id);
    const [row] = svc.transactions.listByMonth("2026-11");
    expect(row?.id).toBe(t.id);
    expect(row?.category.name).toBe("Cafe");
    expect(svc.transactions.monthSummary("2026-11").expense).toBe(10);
    // but cannot be picked for a new transaction
    expectCode(
      () =>
        svc.transactions.create({
          occurredAt: "2026-11-02T10:00:00+07:00",
          categoryId: c.id,
          amount: 1,
        }),
      "NOT_FOUND",
    );
    // and cannot be moved onto it
    const other = mkExpense("Other");
    const t2 = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: other.id,
      amount: 1,
    });
    expectCode(
      () => svc.transactions.update(t2.id, { categoryId: c.id }),
      "NOT_FOUND",
    );
  });

  it("summary: income + expense, balance, excludes deleted and other months", () => {
    const e = mkExpense();
    const i = mkIncome();
    const mk = (categoryId: string, amount: number, day = "02") =>
      svc.transactions.create({
        occurredAt: `2026-11-${day}T10:00:00+07:00`,
        categoryId,
        amount,
      });
    mk(i.id, 10_000_000);
    mk(e.id, 300_000);
    mk(e.id, 200_000);
    const del = mk(e.id, 999);
    svc.transactions.softDelete(del.id);
    mk(i.id, 5, "30");
    svc.transactions.create({
      occurredAt: "2026-12-01T00:00:00+07:00",
      categoryId: e.id,
      amount: 777,
    });
    expect(svc.transactions.monthSummary("2026-11")).toEqual({
      income: 10_000_005,
      expense: 500_000,
      balance: 9_500_005,
    });
    expect(svc.transactions.monthSummary("2027-01")).toEqual({
      income: 0,
      expense: 0,
      balance: 0,
    });
  });

  it("summary uses the category type: changing a type-unlocked category flips it", () => {
    const c = mkExpense("Flip");
    expect(svc.categories.update(c.id, { type: "income" }).type).toBe("income");
    svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 50,
    });
    expect(svc.transactions.monthSummary("2026-11")).toEqual({
      income: 50,
      expense: 0,
      balance: 50,
    });
  });

  it("invalid month -> VALIDATION", () => {
    expectCode(() => svc.transactions.listByMonth("2026-13"), "VALIDATION");
    expectCode(() => svc.transactions.monthSummary("nov"), "VALIDATION");
  });

  it("update: patches fields, bumps updated_at/origin, keeps absent keys", () => {
    const c = mkExpense();
    const c2 = mkExpense("Other");
    const t = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 100,
      note: "a",
    });
    origin = "web";
    svc = makeServices();
    const u = svc.transactions.update(t.id, { amount: 250 });
    expect(u).toMatchObject({
      amount: 250,
      note: "a",
      categoryId: c.id,
      occurredAt: t.occurredAt,
      origin: "web",
    });
    expect(u.updatedAt > t.updatedAt).toBe(true);
    const u2 = svc.transactions.update(t.id, {
      categoryId: c2.id,
      note: null,
      occurredAt: "2026-11-03T03:00:00Z",
    });
    expect(u2).toMatchObject({
      categoryId: c2.id,
      note: null,
      occurredAt: "2026-11-03T10:00:00+07:00",
    });
  });

  it("update validation errors leave the row untouched", () => {
    const c = mkExpense();
    const t = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 100,
    });
    expectCode(
      () => svc.transactions.update(t.id, { amount: 0 }),
      "VALIDATION",
    );
    expectCode(
      () => svc.transactions.update(t.id, { amount: 1.5 }),
      "VALIDATION",
    );
    expect(svc.transactions.get(t.id)).toEqual(t);
  });

  it("update/delete/get of missing or deleted id -> NOT_FOUND", () => {
    expectCode(
      () => svc.transactions.update(uuid(99), { amount: 1 }),
      "NOT_FOUND",
    );
    expectCode(() => svc.transactions.softDelete(uuid(99)), "NOT_FOUND");
    expectCode(() => svc.transactions.get(uuid(99)), "NOT_FOUND");
    const c = mkExpense();
    const t = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 1,
    });
    svc.transactions.softDelete(t.id);
    expectCode(() => svc.transactions.update(t.id, { amount: 2 }), "NOT_FOUND");
    expectCode(() => svc.transactions.softDelete(t.id), "NOT_FOUND");
    expectCode(() => svc.transactions.get(t.id), "NOT_FOUND");
  });

  it("soft delete: row stays, deleted_at/updated_at/origin set, hidden from list", () => {
    const c = mkExpense();
    const t = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 1,
    });
    origin = "web";
    svc = makeServices();
    svc.transactions.softDelete(t.id);
    const rows = db.select().from(transactions).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.deletedAt).not.toBeNull();
    expect(rows[0]?.updatedAt).toBe(rows[0]?.deletedAt);
    expect(rows[0]?.origin).toBe("web");
    expect(svc.transactions.listByMonth("2026-11")).toEqual([]);
  });

  it("nothing is ever hard-deleted across a full lifecycle", () => {
    const c = mkExpense();
    const t = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 1,
    });
    svc.transactions.update(t.id, { amount: 2 });
    svc.transactions.softDelete(t.id);
    svc.categories.softDelete(c.id);
    expect(rowCounts()).toEqual({ categories: 1, transactions: 1 });
  });

  it("a failed write inside the transaction is rolled back (nothing persisted)", () => {
    const c = mkExpense();
    const t = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 1,
    });
    expectCode(
      () => svc.transactions.update(t.id, { amount: 9, categoryId: uuid(500) }),
      "NOT_FOUND",
    );
    expect(svc.transactions.get(t.id).amount).toBe(1);
  });
});

describe("category usage", () => {
  const mk = (categoryId: string, day = 2) =>
    svc.transactions.create({
      occurredAt: `2026-11-${String(day).padStart(2, "0")}T10:00:00+07:00`,
      categoryId,
      amount: 1,
    });

  it("counts live transactions per category, all time, ignoring soft-deleted", () => {
    const a = mkExpense("A");
    const b = mkExpense("B");
    mkExpense("Unused");
    mk(a.id);
    mk(a.id, 3);
    svc.transactions.create({
      occurredAt: "2025-01-02T10:00:00+07:00",
      categoryId: a.id,
      amount: 1,
    });
    const gone = mk(b.id);
    svc.transactions.softDelete(gone.id);
    expect(svc.categories.usage()).toEqual([{ categoryId: a.id, count: 3 }]);
    svc.transactions.restore(gone.id);
    expect(svc.categories.usage()).toEqual(
      expect.arrayContaining([
        { categoryId: a.id, count: 3 },
        { categoryId: b.id, count: 1 },
      ]),
    );
  });

  it("is empty with no transactions", () => {
    mkExpense();
    expect(svc.categories.usage()).toEqual([]);
  });
});

describe("transactions restore", () => {
  const mkTx = () => {
    const c = mkExpense();
    const t = svc.transactions.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 12000,
      note: "x",
    });
    return { c, t };
  };

  it("brings back the same id with deleted_at null, bumped updated_at, new origin", () => {
    const { t } = mkTx();
    svc.transactions.softDelete(t.id);
    const tomb = db.select().from(transactions).all()[0];
    origin = "web";
    svc = makeServices();
    const r = svc.transactions.restore(t.id);
    expect(r).toMatchObject({
      id: t.id,
      deletedAt: null,
      origin: "web",
      amount: 12000,
      note: "x",
      categoryId: t.categoryId,
      occurredAt: t.occurredAt,
    });
    expect(r.updatedAt > (tomb?.updatedAt ?? "")).toBe(true);
    expect(rowCounts().transactions).toBe(1);
    expect(svc.transactions.listByMonth("2026-11")).toHaveLength(1);
    expect(svc.transactions.monthSummary("2026-11").expense).toBe(12000);
  });

  it("already live: returns it untouched (no updated_at bump)", () => {
    const { t } = mkTx();
    expect(svc.transactions.restore(t.id)).toEqual(t);
  });

  it("unknown id -> NOT_FOUND", () => {
    expectCode(() => svc.transactions.restore(uuid(99)), "NOT_FOUND");
  });

  it("restores even when its category was soft-deleted meanwhile (FR-12)", () => {
    const { c, t } = mkTx();
    svc.transactions.softDelete(t.id);
    svc.categories.softDelete(c.id);
    expect(svc.transactions.restore(t.id).deletedAt).toBeNull();
    expect(svc.transactions.listByMonth("2026-11")).toHaveLength(1);
  });
});
