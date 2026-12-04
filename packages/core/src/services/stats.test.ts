import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { JarsError } from "../domain/errors";
import { createServices } from "./index";

let svc: ReturnType<typeof createServices>;
let seq: number;
let nowIso: string;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  const db: JarsDb = d;
  seq = 0;
  nowIso = "2026-11-16T05:00:00.000Z"; // 12:00 VN, 16/11/2026
  svc = createServices(db, {
    origin: "android",
    now: () => nowIso,
    newId: () => uuid(++seq),
  });
});

function tx(
  categoryId: string,
  date: string,
  amount: number,
  time = "10:00:00",
) {
  return svc.transactions.create({
    occurredAt: `${date}T${time}+07:00`,
    categoryId,
    amount,
    note: null,
  });
}

describe("stats.getStats", () => {
  it("month, current: buckets, totals, prev same point, top", () => {
    const food = svc.categories.create({ name: "Ăn", type: "expense" });
    const fuel = svc.categories.create({ name: "Xăng", type: "expense" });
    const pay = svc.categories.create({ name: "Lương", type: "income" });
    tx(food.id, "2026-11-05", 3_000_000);
    tx(food.id, "2026-11-05", 176_667, "23:59:59");
    tx(fuel.id, "2026-11-10", 5_000_000);
    tx(pay.id, "2026-11-05", 13_083_000);
    tx(food.id, "2026-11-20", 999); // after today: still in totals/buckets
    // previous month (Oct, 31 days)
    tx(food.id, "2026-10-05", 4_115_000);
    tx(food.id, "2026-10-16", 42_000);
    tx(food.id, "2026-10-17", 96_000); // after the same point
    tx(pay.id, "2026-10-01", 1_000_000);

    const r = svc.stats.getStats({ period: "month", anchor: "2026-11-16" });
    expect(r.range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(r.buckets).toHaveLength(30);
    expect(r.prevBuckets).toHaveLength(31);
    expect(r.buckets[4]).toEqual({
      key: "2026-11-05",
      income: 13_083_000,
      expense: 3_176_667,
    });
    expect(r.buckets[0]).toEqual({ key: "2026-11-01", income: 0, expense: 0 });
    expect(r.totals).toEqual({
      income: 13_083_000,
      expense: 3_176_667 + 5_000_000 + 999,
      incomeCount: 1,
      expenseCount: 4,
    });
    expect(r.todayIndex).toBe(15);
    expect(r.prevTotalsSamePoint).toEqual({
      income: 1_000_000,
      expense: 4_157_000,
    });
    expect(r.topExpense).toEqual([
      { categoryId: fuel.id, amount: 5_000_000, count: 1 },
      { categoryId: food.id, amount: 3_177_666, count: 3 },
    ]);
  });

  it("soft-deleted transactions ignored; soft-deleted categories still count", () => {
    const old = svc.categories.create({ name: "Cũ", type: "expense" });
    const live = svc.categories.create({ name: "Mới", type: "expense" });
    const gone = tx(live.id, "2026-11-02", 700);
    tx(old.id, "2026-11-02", 300);
    svc.transactions.softDelete(gone.id);
    svc.categories.softDelete(old.id);
    const r = svc.stats.getStats({ period: "month", anchor: "2026-11-01" });
    expect(r.totals.expense).toBe(300);
    expect(r.topExpense).toEqual([
      { categoryId: old.id, amount: 300, count: 1 },
    ]);
  });

  it("top expense capped at 8, descending, income excluded", () => {
    const pay = svc.categories.create({ name: "Lương", type: "income" });
    tx(pay.id, "2026-11-03", 999_999_999);
    for (let i = 1; i <= 10; i++) {
      const c = svc.categories.create({ name: `C${i}`, type: "expense" });
      tx(c.id, "2026-11-03", i * 1000);
    }
    const r = svc.stats.getStats({ period: "month", anchor: "2026-11-16" });
    expect(r.topExpense).toHaveLength(8);
    expect(r.topExpense.map((t) => t.amount)).toEqual([
      10000, 9000, 8000, 7000, 6000, 5000, 4000, 3000,
    ]);
  });

  it("week spanning two months: Monday start", () => {
    nowIso = "2026-11-01T05:00:00.000Z"; // Sunday 1/11 VN
    const c = svc.categories.create({ name: "Ăn", type: "expense" });
    tx(c.id, "2026-10-26", 10);
    tx(c.id, "2026-11-01", 20);
    tx(c.id, "2026-10-25", 5); // Sunday of previous week
    tx(c.id, "2026-11-02", 99); // next week: out
    const r = svc.stats.getStats({ period: "week", anchor: "2026-10-28" });
    expect(r.range).toEqual({ from: "2026-10-26", to: "2026-11-01" });
    expect(r.buckets[0]?.key).toBe("2026-10-26");
    expect(r.totals.expense).toBe(30);
    expect(r.todayIndex).toBe(6);
    expect(r.prevBuckets[6]).toEqual({
      key: "2026-10-25",
      income: 0,
      expense: 5,
    });
    expect(r.prevTotalsSamePoint.expense).toBe(5);
  });

  it("past year: month buckets, full prev year, todayIndex null", () => {
    const c = svc.categories.create({ name: "Ăn", type: "expense" });
    tx(c.id, "2025-01-31", 100);
    tx(c.id, "2025-12-31", 200, "23:30:00");
    tx(c.id, "2024-12-31", 7);
    tx(c.id, "2026-01-01", 900, "00:00:00");
    const r = svc.stats.getStats({ period: "year", anchor: "2025-06-15" });
    expect(r.buckets).toHaveLength(12);
    expect(r.buckets[0]).toEqual({ key: "2025-01", income: 0, expense: 100 });
    expect(r.buckets[11]?.expense).toBe(200);
    expect(r.totals.expense).toBe(300);
    expect(r.todayIndex).toBeNull();
    expect(r.prevTotalsSamePoint.expense).toBe(7);
  });

  it("current year: prev compared up to the same month", () => {
    const c = svc.categories.create({ name: "Ăn", type: "expense" });
    tx(c.id, "2025-11-30", 10);
    tx(c.id, "2025-12-01", 90);
    const r = svc.stats.getStats({ period: "year", anchor: "2026-11-16" });
    expect(r.todayIndex).toBe(10);
    expect(r.prevTotalsSamePoint.expense).toBe(10);
  });

  it("rejects bad input with VALIDATION", () => {
    for (const q of [
      { period: "day", anchor: "2026-11-16" },
      { period: "month", anchor: "2026-11" },
      { period: "month", anchor: "2026-02-30" },
    ]) {
      let err: unknown;
      try {
        svc.stats.getStats(q as never);
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(JarsError);
      expect((err as JarsError).code).toBe("VALIDATION");
    }
  });
});
