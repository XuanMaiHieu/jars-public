import * as schema from "@jars/db";
import { balanceCheckpoints } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { JarsError, type JarsErrorCode } from "../domain/errors";
import { createTxAggregate } from "./checkpoints";
import { createServices } from "./index";

let db: JarsDb;
let seq: number;
let clock: number;
let svc: ReturnType<typeof createServices>;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  clock = 0;
  svc = createServices(db, {
    origin: "web",
    // 16/11/2026 12:00 VN, +1 ms per read
    now: () => new Date(Date.UTC(2026, 10, 16, 5, 0, 0, clock++)).toISOString(),
    newId: () => uuid(++seq),
  });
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

const NOV1 = "2026-11-01T00:00:00+07:00";

function seedReal() {
  const pay = svc.categories.create({ name: "Lương IT", type: "income" });
  const food = svc.categories.create({ name: "Ăn uống", type: "expense" });
  const oct = svc.transactions.create({
    occurredAt: "2026-10-20T10:00:00+07:00",
    categoryId: food.id,
    amount: 6_257_606,
  });
  const income = svc.transactions.create({
    occurredAt: "2026-11-05T09:00:00+07:00",
    categoryId: pay.id,
    amount: 13_083_000,
  });
  const spend = svc.transactions.create({
    occurredAt: "2026-11-10T12:00:00+07:00",
    categoryId: food.id,
    amount: 8_889_667,
  });
  const c = svc.checkpoints.create({ at: NOV1, amount: 134_137_924 });
  return { pay, food, oct, income, spend, c };
}

describe("createTxAggregate (SQL sums)", () => {
  it("income +, expense −, live only; deleted categories still count", () => {
    const { food, spend } = seedReal();
    const agg = createTxAggregate(db);
    const all = { after: null, until: "2026-12-01T00:00:00+07:00" };
    expect(agg.net({ ...all, untilInclusive: false })).toBe(
      13_083_000 - 8_889_667 - 6_257_606,
    );
    svc.categories.softDelete(food.id); // FR-12: transactions stay
    expect(agg.net({ ...all, untilInclusive: false })).toBe(
      13_083_000 - 8_889_667 - 6_257_606,
    );
    svc.transactions.softDelete(spend.id);
    expect(agg.net({ ...all, untilInclusive: false })).toBe(
      13_083_000 - 6_257_606,
    );
  });

  it("bounds: (after, until] vs (after, until), any offset normalised", () => {
    seedReal();
    const agg = createTxAggregate(db);
    const at = "2026-11-05T02:00:00Z"; // = 09:00 VN, exactly the income
    expect(agg.net({ after: NOV1, until: at, untilInclusive: true })).toBe(
      13_083_000,
    );
    expect(agg.net({ after: NOV1, until: at, untilInclusive: false })).toBe(0);
    expect(agg.net({ after: at, until: at, untilInclusive: true })).toBe(0);
  });
});

describe("checkpoint service", () => {
  it("real data: balance 138.331.257 from the 01/11 checkpoint", () => {
    const { c } = seedReal();
    expect(svc.checkpoints.balance()).toEqual({
      balance: 138_331_257,
      checkpoint: c,
    });
    expect(svc.checkpoints.balance("2026-10-31T23:59:59+07:00")).toEqual({
      balance: null,
      checkpoint: null,
    });
    expect(svc.checkpoints.monthBalances("2026-11")).toEqual({
      opening: null,
      closing: 138_331_257,
      adjustments: 0,
      projected: false,
      startCheckpoint: { at: NOV1, amount: 134_137_924 },
    });
    expect(svc.checkpoints.monthBalances("2026-12")).toMatchObject({
      opening: 138_331_257,
      projected: true,
    });
  });

  it("editing / deleting after the checkpoint changes the balance; before does not (cases 1–3)", () => {
    const { oct, spend } = seedReal();
    const bal = () => svc.checkpoints.balance().balance;
    const income = svc.transactions.monthSummary("2026-10");

    // case 2: before the checkpoint → balance unchanged, October totals change
    svc.transactions.update(oct.id, { amount: 1 });
    expect(bal()).toBe(138_331_257);
    expect(svc.transactions.monthSummary("2026-10").expense).not.toBe(
      income.expense,
    );
    svc.transactions.softDelete(oct.id);
    expect(bal()).toBe(138_331_257);

    // case 1: after → changes
    svc.transactions.update(spend.id, { amount: 9_000_000 });
    expect(bal()).toBe(134_137_924 + 13_083_000 - 9_000_000);
    svc.transactions.softDelete(spend.id);
    expect(bal()).toBe(134_137_924 + 13_083_000);
    svc.transactions.restore(spend.id);

    // case 3: moved across the checkpoint → new date decides
    svc.transactions.update(spend.id, {
      occurredAt: "2026-10-31T23:59:00+07:00",
    });
    expect(bal()).toBe(134_137_924 + 13_083_000);
    svc.transactions.update(spend.id, { occurredAt: NOV1 }); // = c.at: inside
    expect(bal()).toBe(134_137_924 + 13_083_000);
    svc.transactions.update(spend.id, {
      occurredAt: "2026-11-01T00:00:01+07:00",
    });
    expect(bal()).toBe(134_137_924 + 13_083_000 - 9_000_000);
  });

  it("create normalises `at`, stamps origin / updated_at, allows 0 and negative", () => {
    const c = svc.checkpoints.create({
      at: "2026-11-10T01:02:03.456Z",
      amount: -5_000,
      note: "  thẻ tín dụng  ",
    });
    expect(c).toMatchObject({
      id: uuid(1),
      at: "2026-11-10T08:02:03+07:00",
      amount: -5_000,
      note: "thẻ tín dụng",
      origin: "web",
      updatedAt: "2026-11-16T05:00:00.000Z",
      deletedAt: null,
    });
    expect(svc.checkpoints.create({ at: NOV1, amount: 0 }).amount).toBe(0);
  });

  it("validation: non-integer amount, bad `at`, bad month", () => {
    expectCode(
      () => svc.checkpoints.create({ at: NOV1, amount: 1.5 }),
      "VALIDATION",
    );
    expectCode(
      () => svc.checkpoints.create({ at: "2026-11-01", amount: 1 }),
      "VALIDATION",
    );
    expectCode(
      () =>
        svc.checkpoints.create({
          at: NOV1,
          amount: Number.MAX_SAFE_INTEGER + 1,
        }),
      "VALIDATION",
    );
    expectCode(() => svc.checkpoints.list({ month: "2026-13" }), "VALIDATION");
    expectCode(() => svc.checkpoints.monthBalances("11/2026"), "VALIDATION");
    expectCode(() => svc.checkpoints.balance("hôm qua"), "VALIDATION");
  });

  it("update patches only given fields and bumps updated_at; unknown / deleted → NOT_FOUND", () => {
    const c = svc.checkpoints.create({ at: NOV1, amount: 1, note: "a" });
    const u = svc.checkpoints.update(c.id, {
      at: "2026-11-02T00:00:00Z",
      note: null,
    });
    expect(u).toMatchObject({
      at: "2026-11-02T07:00:00+07:00",
      amount: 1,
      note: null,
    });
    expect(u.updatedAt > c.updatedAt).toBe(true);
    svc.checkpoints.softDelete(c.id);
    expectCode(() => svc.checkpoints.update(c.id, { amount: 2 }), "NOT_FOUND");
    expectCode(() => svc.checkpoints.softDelete(c.id), "NOT_FOUND");
    expectCode(() => svc.checkpoints.get(uuid(99)), "NOT_FOUND");
  });

  it("delete is soft (row kept, deleted_at = updated_at) and recomputes the balance (case 9)", () => {
    seedReal();
    const later = svc.checkpoints.create({
      at: "2026-11-12T00:00:00+07:00",
      amount: 140_000_000,
    });
    expect(svc.checkpoints.balance().balance).toBe(140_000_000);
    svc.checkpoints.softDelete(later.id);
    const row = db.select().from(balanceCheckpoints).all();
    expect(row).toHaveLength(2);
    const del = row.find((r) => r.id === later.id);
    expect(del?.deletedAt).not.toBeNull();
    expect(del?.deletedAt).toBe(del?.updatedAt);
    expect(svc.checkpoints.balance().balance).toBe(138_331_257);
  });

  it("list: newest first, month filter in VN time, adjustment over ALL checkpoints", () => {
    const { food } = seedReal();
    const mid = svc.checkpoints.create({
      at: "2026-11-11T00:00:00+07:00",
      amount: 138_000_000,
    });
    const boundary = svc.checkpoints.create({
      at: "2026-11-30T17:00:00Z", // 01/12 00:00 VN → December
      amount: 1,
    });
    svc.transactions.create({
      occurredAt: "2026-11-11T00:00:00+07:00", // at `mid`: inside it
      categoryId: food.id,
      amount: 500,
    });
    const nov = svc.checkpoints.list({ month: "2026-11" });
    expect(nov.map((c) => c.id)).toEqual([mid.id, uuid(6)]);
    expect(nov[0]?.adjustment).toBe(
      138_000_000 - (134_137_924 + 13_083_000 - 8_889_667 - 500),
    );
    expect(nov[1]?.adjustment).toBeNull();
    expect(svc.checkpoints.list({ month: "2026-12" })).toEqual([
      { ...boundary, adjustment: 1 - 138_000_000 },
    ]);
    expect(svc.checkpoints.list().map((c) => c.id)).toEqual([
      boundary.id,
      mid.id,
      uuid(6),
    ]);
    // Nov summary: the mid-month checkpoint is an adjustment
    expect(svc.checkpoints.monthBalances("2026-11")).toMatchObject({
      opening: null,
      closing: 138_000_000,
      adjustments: nov[0]?.adjustment,
    });
    // December: opening = Nov closing; invariant with the real month totals
    const dec = svc.checkpoints.monthBalances("2026-12");
    const flow = svc.transactions.monthSummary("2026-12");
    expect(dec.opening).toBe(138_000_000);
    expect(
      (dec.opening ?? 0) + flow.income - flow.expense + dec.adjustments,
    ).toBe(dec.closing);
  });
});
