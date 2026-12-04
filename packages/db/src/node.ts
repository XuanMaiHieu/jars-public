import { fileURLToPath } from "node:url";

/**
 * Absolute path of the drizzle-kit migrations folder (SQL files +
 * `meta/_journal.json`). Node only — server usage:
 *
 * ```ts
 * import Database from "better-sqlite3";
 * import { drizzle } from "drizzle-orm/better-sqlite3";
 * import { migrate } from "drizzle-orm/better-sqlite3/migrator";
 * import { migrationsFolder } from "@jars/db/node";
 *
 * const sqlite = new Database(path);
 * sqlite.pragma("foreign_keys = ON"); // SQLite default is OFF, per connection
 * migrate(drizzle(sqlite), { migrationsFolder });
 * ```
 *
 * Expo (not implemented here) cannot read a folder at runtime.
 * `drizzle-orm/expo-sqlite/migrator` instead takes `{ journal, migrations }`
 * from a bundled `migrations.js` (`import journal from "./meta/_journal.json"`
 * + `import m0000 from "./0000_*.sql"`). drizzle-kit emits that file when the
 * config has `driver: "expo"`; the client must then let Metro bundle `.sql`
 * (`resolver.sourceExts.push("sql")` + `babel-plugin-inline-import` for
 * `.sql`). Run it via `useMigrations(db, migrations)` at app start.
 */
export const migrationsFolder: string = fileURLToPath(
  new URL("../migrations", import.meta.url),
);
