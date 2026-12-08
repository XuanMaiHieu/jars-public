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

const NOW = "2026-12-08T01:00:00.000Z";
const CHECK = /CHECK constraint failed/;

function partialMigrations(count: number): string {
  const dir = mkdtempSync(join(tmpdir(), "jars-mig8-"));
  mkdirSync(join(dir, "meta"));
  const journal = JSON.parse(
    readFileSync(join(migrationsFolder, "meta/_journal.json"), "utf8"),
  ) as Journal;
  const entries = journal.entries.slice(0, count);
  for (const e of entries) {
    copyFileSync(
      join(migrationsFolder, `${e.tag}.sql`),
      join(dir, `${e.tag}.sql`),
    );
  }
  writeFileSync(
    join(dir, "meta/_journal.json"),
    JSON.stringify({ ...journal, entries }),
  );
  return dir;
}

describe("migration 0008 (giới hạn chi tháng trên hũ)", () => {
  let db: Database.Database;
  let dir: string;

  beforeEach(() => {
    dir = partialMigrations(8);
    db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
    migrate(drizzle(db), { migrationsFolder: dir });
    db.prepare(
      "INSERT INTO jars (id, name, kind, parent_id, start_date, target, deadline, feed_bps, updated_at, origin) VALUES ('s1', 'Thiết yếu', 'spend', NULL, '2026-01-01', NULL, NULL, NULL, ?, 'web')",
    ).run(NOW);
    migrate(drizzle(db), { migrationsFolder });
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("giữ nguyên hũ cũ với monthly_limit = NULL", () => {
    const row = db
      .prepare("SELECT name, monthly_limit FROM jars WHERE id = 's1'")
      .get();
    expect(row).toEqual({
      name: "Thiết yếu",
      monthly_limit: null,
    });
  });

  it("monthly_limit chỉ nhận NULL hoặc số nguyên > 0", () => {
    const set = (v: number | null) =>
      db.prepare("UPDATE jars SET monthly_limit = ? WHERE id = 's1'").run(v);
    expect(() => set(4_000_000)).not.toThrow();
    expect(() => set(null)).not.toThrow();
    for (const v of [0, -100, 1.5]) expect(() => set(v)).toThrow(CHECK);
  });
});
