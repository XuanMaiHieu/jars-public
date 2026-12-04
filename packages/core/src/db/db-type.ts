import type * as schema from "@jars/db";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";

/**
 * A *synchronous* Drizzle SQLite database over the Jars schema (ADR 11).
 * - `BetterSQLite3Database<typeof schema>` (server) is assignable to it.
 * - `ExpoSQLiteDatabase<typeof schema>` (Android) is assignable to it.
 * TRunResult is `unknown` because the two drivers return different run-result
 * shapes: never read `.changes` / `.lastInsertRowid`; use `.returning()`.
 */
export type JarsDb = BaseSQLiteDatabase<"sync", unknown, typeof schema>;

/** The `tx` handed to the callback of `db.transaction`. */
export type JarsTx = Parameters<Parameters<JarsDb["transaction"]>[0]>[0];
