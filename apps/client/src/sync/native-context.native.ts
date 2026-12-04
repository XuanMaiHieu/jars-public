import {
  createGoogleSheets,
  createSyncRunner,
  type FetchLike,
  type JarsDb,
  migrateLegacyThangCu,
  ServiceAccountTokenProvider,
  type SyncRunner,
  withLegacyMigration,
} from "@jars/core";
import * as schema from "@jars/db";
import migrations from "@jars/db/migrations";
// Sub-paths on purpose: the package index pulls in expo-sqlite + react (REPORT Q1, ADR 11).
import { drizzle } from "drizzle-orm/expo-sqlite/driver";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import Constants from "expo-constants";
import { openDatabaseSync } from "expo-sqlite";
import { type EmbeddedSync, parseEmbeddedSync } from "./embedded-config";

const REQUEST_TIMEOUT_MS = 30_000;

export interface NativeContext {
  db: JarsDb;
  /** Undefined when the APK was built without `JARS_EMBED_SYNC=1` (sync "not configured"). */
  runner: SyncRunner | undefined;
}

/** `fetch` with a timeout (core leaves timeouts to the injector). */
const timedFetch: FetchLike = async (url, init) => {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
};

function buildRunner(db: JarsDb, cfg: EmbeddedSync): SyncRunner {
  const tokens = new ServiceAccountTokenProvider({
    clientEmail: cfg.clientEmail,
    privateKeyPem: cfg.privateKey,
    fetch: timedFetch,
    now: () => Date.now(),
  });
  const sheets = createGoogleSheets({
    spreadsheetId: cfg.sheetId,
    tokens,
    fetch: timedFetch,
  });
  const runner = createSyncRunner({
    db,
    sheets,
    origin: "android",
    onLog: (l) => {
      if (l.level !== "info") console.warn(`sync: ${l.event} ${l.message}`);
    },
  });
  // Fresh install: the DB is empty at startup, so "Tháng cũ" → checkpoints
  // also runs after pulls until the DB is flagged (ADR 17).
  return withLegacyMigration(runner, db, {
    origin: "android",
    onError: (e) =>
      console.warn(
        `migration "Tháng cũ": ${e instanceof Error ? e.message : String(e)}`,
      ),
  });
}

let context: Promise<NativeContext> | null = null;

/**
 * One DB connection and one sync runner per JS context (runner lock + backoff
 * live in the runner). The UI, the foreground controller and the background
 * task all share this.
 */
export function getNativeContext(): Promise<NativeContext> {
  if (!context) {
    context = (async () => {
      const sqlite = openDatabaseSync("jars.db");
      sqlite.execSync("PRAGMA foreign_keys = ON;");
      const db = drizzle(sqlite, { schema });
      await migrate(db, migrations);
      // One-time "Tháng cũ" → checkpoints (ADR 17), before the runner exists
      // so it always precedes the first sync cycle.
      migrateLegacyThangCu(db, { origin: "android" });
      const cfg = parseEmbeddedSync(Constants.expoConfig?.extra);
      return { db, runner: cfg ? buildRunner(db, cfg) : undefined };
    })().catch((e: unknown) => {
      context = null;
      throw e;
    });
  }
  return context;
}
