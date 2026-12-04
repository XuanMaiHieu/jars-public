import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { createCategoryService } from "./categories";
import { createContext } from "./context";
import { createSearchService } from "./search";
import { createTransactionService } from "./transactions";

let db: JarsDb;
let seq: number;
let search: ReturnType<typeof createSearchService>;
let category: ReturnType<typeof createCategoryService>;
let transaction: ReturnType<typeof createTransactionService>;
const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ctx = () =>
  createContext("android", {
    now: () => "2026-11-15T00:00:00.000Z",
    newId: () => uuid(++seq),
  });

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const drizzleDb = drizzle(sqlite, { schema });
  migrate(drizzleDb, { migrationsFolder });
  db = drizzleDb as unknown as JarsDb;
  seq = 0;
  search = createSearchService(db, ctx());
  category = createCategoryService(db, ctx());
  transaction = createTransactionService(db, ctx());
});

async function seed(name: string, type: "income" | "expense" = "expense") {
  return category.create({ name, type, icon: null, color: null });
}

describe("createSearchService", () => {
  it("includes soft-deleted categories, applies inclusive dates and stable paging", async () => {
    const c = await seed("Đồ ăn");
    await transaction.create({
      occurredAt: "2026-11-02T23:59:00+07:00",
      categoryId: c.id,
      amount: 50_000,
      note: "Bún",
    });
    await transaction.create({
      occurredAt: "2026-11-03T00:00:00+07:00",
      categoryId: c.id,
      amount: 60_000,
      note: "Bún",
    });
    await transaction.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: c.id,
      amount: 70_000,
      note: "Bún",
    });
    await category.softDelete(c.id);
    const result = search.search({
      from: "2026-11-02",
      to: "2026-11-02",
      limit: 1,
    });
    expect(result.total).toBe(2);
    expect(result.items[0]?.occurredAt).toBe("2026-11-02T23:59:00+07:00");
    expect(result.items[0]?.category.name).toBe("Đồ ăn");
    expect(result.hasMore).toBe(true);
  });

  it("computes totals across pages and sorts equal timestamps by id", async () => {
    const c = await seed("Lương", "income");
    for (let i = 0; i < 3; i++)
      await transaction.create({
        occurredAt: "2026-11-02T12:00:00+07:00",
        categoryId: c.id,
        amount: (i + 1) * 100,
        note: null,
      });
    const first = search.search({ limit: 1 });
    const second = search.search({ limit: 1, offset: 1 });
    expect(first.total).toBe(3);
    expect(first.totals).toEqual({ income: 600, expense: 0 });
    expect(first.items[0]?.id).toBe(uuid(4));
    expect(second.items[0]?.id).toBe(uuid(3));
  });

  it("filters soft-deleted transactions, type, category ids, and amount bounds", async () => {
    const expense = await seed("Ăn uống");
    const income = await seed("Lương", "income");
    const low = await transaction.create({
      occurredAt: "2026-11-01T10:00:00+07:00",
      categoryId: expense.id,
      amount: 100,
      note: null,
    });
    await transaction.create({
      occurredAt: "2026-11-02T10:00:00+07:00",
      categoryId: expense.id,
      amount: 200,
      note: null,
    });
    await transaction.create({
      occurredAt: "2026-11-03T10:00:00+07:00",
      categoryId: income.id,
      amount: 300,
      note: null,
    });
    await transaction.softDelete(low.id);
    await category.softDelete(expense.id);

    expect(
      search.search({
        type: "expense",
        categoryIds: [expense.id],
        minAmount: 150,
        maxAmount: 250,
      }).total,
    ).toBe(1);
    expect(search.search({ type: "income" }).items[0]?.category.type).toBe(
      "income",
    );
    expect(search.search({ type: "expense" }).total).toBe(1);
    expect(
      search.search({
        categoryIds: [income.id],
        minAmount: 250,
        maxAmount: 350,
      }).total,
    ).toBe(1);
    expect(
      search.search({ categoryIds: [expense.id], offset: 5 }).items,
    ).toEqual([]);
    expect(
      search.search({ categoryIds: [expense.id], offset: 5 }).hasMore,
    ).toBe(false);
  });

  it("does not join text tokens across the note and category boundary", async () => {
    const c = await seed("uong");
    await transaction.create({
      occurredAt: "2026-11-01T10:00:00+07:00",
      categoryId: c.id,
      amount: 10,
      note: "an",
    });
    expect(search.search({ text: "anuong" }).total).toBe(0);
  });

  it("rejects invalid dates, reversed ranges, amount ranges, and excess fields", async () => {
    for (const q of [
      { from: "2026-02-30" },
      { from: "2026-11-03", to: "2026-11-02" },
      { minAmount: 5, maxAmount: 4 },
      { limit: 201 },
      { nope: true },
    ])
      expect(() => search.search(q as never)).toThrowError(
        expect.objectContaining({ code: "VALIDATION" }),
      );
  });

  it("searches 5,000 transactions within the soft performance budget", async () => {
    const c = await seed("Ăn uống");
    const rows = Array.from({ length: 5_000 }, (_, i) => ({
      id: uuid(i + 100),
      occurredAt: `2026-11-${String((i % 28) + 1).padStart(2, "0")}T12:00:00+07:00`,
      categoryId: c.id,
      amount: i + 1,
      note: i % 2 === 0 ? "bún bò" : "khác",
      updatedAt: "2026-11-15T00:00:00.000Z",
      deletedAt: null,
      origin: "android" as const,
    }));
    for (let i = 0; i < rows.length; i += 400) {
      db.insert(schema.transactions)
        .values(rows.slice(i, i + 400))
        .run();
    }
    const start = performance.now();
    expect(search.search({ text: "bun bo" }).total).toBe(2_500);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
