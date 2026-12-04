import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { type JarsDb, migrateLegacyThangCu } from "@jars/core";
import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

export interface OpenedDatabase {
  db: JarsDb;
  /** Cheap liveness probe; throws when the connection is unusable. */
  ping(): void;
  close(): void;
}

/**
 * Opens (creating the parent dir) a SQLite file, sets pragmas, runs the
 * schema migrations, then the one-time data migration "Tháng cũ" →
 * balance checkpoints (ADR 17). Called before the sync runner / scheduler
 * exist, so it always lands before the first sync cycle.
 */
export function openDatabase(path: string): OpenedDatabase {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder });
  const legacy = migrateLegacyThangCu(db, { origin: "web" });
  if (legacy.checkpointsCreated + legacy.categoriesDeleted > 0) {
    console.log(
      `migration "Tháng cũ" → chốt số dư: ${legacy.checkpointsCreated} lần chốt, ${legacy.transactionsDeleted} giao dịch, ${legacy.categoriesDeleted} danh mục xoá mềm`,
    );
  }
  return {
    db,
    ping: () => {
      sqlite.prepare("SELECT 1").get();
    },
    close: () => sqlite.close(),
  };
}
