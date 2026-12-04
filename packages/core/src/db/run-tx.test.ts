import * as schema from "@jars/db";
import { categories } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "./db-type";
import { runTx } from "./run-tx";

const NOW = "2026-11-15T01:00:00.000Z";
const row = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  name: `Cat ${n}`,
  type: "expense" as const,
  updatedAt: NOW,
  origin: "web" as const,
});

let db: JarsDb;
const count = () => db.select().from(categories).all().length;

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d; // BetterSQLite3Database<typeof schema> is assignable to JarsDb (ADR 11)
});

describe("runTx", () => {
  it("commits and returns the callback value", () => {
    const n = runTx(db, (tx) => {
      tx.insert(categories).values(row(1)).run();
      tx.insert(categories).values(row(2)).run();
      return 2;
    });
    expect(n).toBe(2);
    expect(count()).toBe(2);
  });

  it("rolls back and rethrows when the callback throws", () => {
    expect(() =>
      runTx(db, (tx) => {
        tx.insert(categories).values(row(1)).run();
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(count()).toBe(0);
  });

  it("rolls back on a constraint violation", () => {
    expect(() =>
      runTx(db, (tx) => {
        tx.insert(categories).values(row(1)).run();
        tx.insert(categories).values(row(1)).run(); // duplicate PK
      }),
    ).toThrow();
    expect(count()).toBe(0);
  });

  it("rejects an async callback at runtime and rolls back", () => {
    const bad = (async (tx: Parameters<Parameters<typeof runTx>[1]>[0]) => {
      tx.insert(categories).values(row(1)).run();
      return 1;
    }) as unknown as Parameters<typeof runTx<number>>[1];
    expect(() => runTx(db, bad)).toThrow(/synchronous/);
    expect(count()).toBe(0);
  });

  it("rejects a rejecting promise without an unhandled rejection", () => {
    const bad = (() =>
      Promise.reject(new Error("late"))) as unknown as Parameters<
      typeof runTx<number>
    >[1];
    expect(() => runTx(db, bad)).toThrow(/synchronous/);
    expect(count()).toBe(0);
  });

  it("rejects a bare thenable", () => {
    // biome-ignore lint/suspicious/noThenProperty: a thenable is the point of this test
    const thenable = { then: () => undefined };
    const bad = (() => thenable) as unknown as Parameters<
      typeof runTx<number>
    >[1];
    expect(() => runTx(db, bad)).toThrow(/synchronous/);
  });

  it("rejects async callbacks at type level", () => {
    // Never executed; compile-time check only (tsc -p tsconfig.test.json).
    const typeOnly = () => {
      // @ts-expect-error async callback must not compile
      runTx(db, async (tx) => {
        tx.insert(categories).values(row(1)).run();
        return 1;
      });
      // @ts-expect-error Promise-returning callback must not compile
      runTx(db, () => Promise.resolve(1));
      const ok: number = runTx(db, () => 1);
      return ok;
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("supports nested savepoints: inner failure keeps outer data", () => {
    runTx(db, (tx) => {
      tx.insert(categories).values(row(1)).run();
      try {
        tx.transaction((inner) => {
          inner.insert(categories).values(row(2)).run();
          throw new Error("inner");
        });
      } catch {
        // swallowed: only the savepoint rolls back
      }
    });
    expect(
      db
        .select()
        .from(categories)
        .all()
        .map((c) => c.name),
    ).toEqual(["Cat 1"]);
  });
});
