import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrationsFolder } from "./node";

type Journal = { entries: { tag: string }[] };

const NOW = "2026-12-02T01:00:00.000Z";
const CHECK = /CHECK constraint failed/;

/** Copies the first `count` migrations into a temp folder. */
function partialMigrations(count: number): string {
  const dir = mkdtempSync(join(tmpdir(), "jars-mig7-"));
  mkdirSync(join(dir, "meta"));
  const journal = JSON.parse(
    readFileSync(join(migrationsFolder, "meta/_journal.json"), "utf8"),
  ) as Journal;
  const entries = journal.entries.slice(0, count);
  for (const e of entries)
    copyFileSync(
      join(migrationsFolder, `${e.tag}.sql`),
      join(dir, `${e.tag}.sql`),
    );
  writeFileSync(
    join(dir, "meta/_journal.json"),
    JSON.stringify({ ...journal, entries }),
  );
  return dir;
}

describe("migration 0007 (khoản cố định + mục tiêu định kỳ)", () => {
  let db: Database.Database;
  let dir: string;

  beforeEach(() => {
    dir = partialMigrations(7);
    db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
    migrate(drizzle(db), { migrationsFolder: dir });
    db.prepare(
      "INSERT INTO jars (id, name, kind, parent_id, start_date, target, deadline, feed_bps, updated_at, origin) VALUES ('g1', 'Bảo hiểm', 'goal', 'p1', '2026-01-01', 12000000, '2026-08-31', 1000, ?, 'web')",
    ).run(NOW);
    migrate(drizzle(db), { migrationsFolder });
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("giữ nguyên dòng hũ cũ, 2 cột mới là NULL", () => {
    const row = db
      .prepare(
        "SELECT name, renew_months, cycle_start FROM jars WHERE id = 'g1'",
      )
      .get();
    expect(row).toEqual({
      name: "Bảo hiểm",
      renew_months: null,
      cycle_start: null,
    });
  });

  it("renew_months chỉ nhận số nguyên 1–36", () => {
    const set = (v: number) =>
      db.prepare("UPDATE jars SET renew_months = ? WHERE id = 'g1'").run(v);
    expect(() => set(12)).not.toThrow();
    for (const v of [0, 37, 1.5]) expect(() => set(v)).toThrow(CHECK);
  });

  it("jar_bills kiểm số tiền, ngày chi và tháng kết thúc", () => {
    const insert = (amount: number, dueDay: number, end: string | null) =>
      db
        .prepare(
          "INSERT INTO jar_bills (id, jar_id, name, amount, due_day, start_month, end_month, updated_at, origin) VALUES (?, 'j1', 'Tiền nhà', ?, ?, '2026-12', ?, ?, 'web')",
        )
        .run(crypto.randomUUID(), amount, dueDay, end, NOW);
    expect(() => insert(3_000_000, 5, null)).not.toThrow();
    expect(() => insert(68_000, 31, "2027-06")).not.toThrow();
    expect(() => insert(0, 5, null)).toThrow(CHECK);
    expect(() => insert(1000, 32, null)).toThrow(CHECK);
    expect(() => insert(1000, 5, "2026-11")).toThrow(CHECK);
  });

  it("jar_bill_marks: paid phải có giao dịch, skip thì không", () => {
    const insert = (kind: string, tx: string | null) =>
      db
        .prepare(
          "INSERT INTO jar_bill_marks (id, bill_id, month, kind, transaction_id, updated_at, origin) VALUES (?, 'b1', '2026-12', ?, ?, ?, 'web')",
        )
        .run(crypto.randomUUID(), kind, tx, NOW);
    expect(() => insert("paid", "t1")).not.toThrow();
    expect(() => insert("skip", null)).not.toThrow();
    expect(() => insert("paid", null)).toThrow(CHECK);
    expect(() => insert("skip", "t1")).toThrow(CHECK);
  });

  it("goal_cycle_marks: hạn kỳ không trước mốc", () => {
    const insert = (start: string, deadline: string) =>
      db
        .prepare(
          "INSERT INTO goal_cycle_marks (id, jar_id, cycle_start, cycle_deadline, kind, updated_at, origin) VALUES (?, 'g1', ?, ?, 'skip', ?, 'web')",
        )
        .run(crypto.randomUUID(), start, deadline, NOW);
    expect(() => insert("2026-01-01", "2026-08-31")).not.toThrow();
    expect(() => insert("2026-09-01", "2026-08-31")).toThrow(CHECK);
  });
});
