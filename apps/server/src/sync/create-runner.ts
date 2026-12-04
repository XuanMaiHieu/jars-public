import { readFileSync } from "node:fs";
import {
  createGoogleSheets,
  createSyncRunner,
  type FetchLike,
  type JarsDb,
  ServiceAccountTokenProvider,
  type SyncRunner,
  withLegacyMigration,
} from "@jars/core";

export interface ServiceAccountKey {
  clientEmail: string;
  privateKey: string;
}

/** Reads the service-account JSON. Errors never quote the file content. */
export function readServiceAccountKey(path: string): ServiceAccountKey {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error("Không đọc được GOOGLE_SA_KEY_FILE (JSON service account)");
  }
  const rec = (parsed ?? {}) as Record<string, unknown>;
  if (
    typeof rec.client_email !== "string" ||
    typeof rec.private_key !== "string"
  ) {
    throw new Error("GOOGLE_SA_KEY_FILE thiếu client_email / private_key");
  }
  return { clientEmail: rec.client_email, privateKey: rec.private_key };
}

/** Real runner over Google Sheets (global `fetch`), origin "web". Key stays in this process. */
export function createServerSyncRunner(opts: {
  db: JarsDb;
  sheetId: string;
  keyFile: string;
  fetch?: FetchLike;
}): SyncRunner {
  const key = readServiceAccountKey(opts.keyFile);
  // Core leaves timeouts to the injector: a hung request must not wedge the scheduler.
  const fetchFn: FetchLike =
    opts.fetch ??
    ((url, init) =>
      fetch(url, { ...init, signal: AbortSignal.timeout(30_000) }));
  const tokens = new ServiceAccountTokenProvider({
    clientEmail: key.clientEmail,
    privateKeyPem: key.privateKey,
    fetch: fetchFn,
    now: () => Date.now(),
  });
  const sheets = createGoogleSheets({
    spreadsheetId: opts.sheetId,
    tokens,
    fetch: fetchFn,
  });
  const runner = createSyncRunner({
    db: opts.db,
    sheets,
    origin: "web",
    onLog: (l) => {
      if (l.level !== "info") console.warn(`sync: ${l.event} ${l.message}`);
    },
  });
  // "Tháng cũ" → checkpoints also after pulls, for a DB that was empty at
  // startup (ADR 17). Stops for good once the DB is flagged.
  return withLegacyMigration(runner, opts.db, {
    origin: "web",
    onError: (e) =>
      console.warn(
        `migration "Tháng cũ": ${e instanceof Error ? e.message : String(e)}`,
      ),
  });
}
