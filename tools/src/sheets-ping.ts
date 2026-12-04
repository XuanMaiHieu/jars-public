// S-01 live check: authenticate with the real core client, ensureTabs (no-op on
// the dev sheet) and read the header rows. Writes NO data rows.
//   pnpm --filter @jars/tools sheets:ping
// Reads SHEET_ID + GOOGLE_SA_KEY_FILE (relative to the .env's directory) from
// the main repo .env (override path with JARS_ENV_FILE). Prints ONLY HTTP-level
// results, tab titles and headers — never the key, the JWT or the token.
import { readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createGoogleSheets,
  type FetchLike,
  isSheetsError,
  ServiceAccountTokenProvider,
  SHEET_TAB_SPECS,
} from "@jars/core";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ENV_FILE = process.env.JARS_ENV_FILE ?? join(repoRoot, ".env");

function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trimStart().startsWith("#")) continue;
    out[m[1] as string] = (m[2] as string).replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

async function main(): Promise<void> {
  const env = parseEnv(readFileSync(ENV_FILE, "utf8"));
  const spreadsheetId = env.SHEET_ID;
  const keyFile = env.GOOGLE_SA_KEY_FILE;
  if (!spreadsheetId || !keyFile) {
    throw new Error("SHEET_ID / GOOGLE_SA_KEY_FILE missing in .env");
  }
  const keyPath = isAbsolute(keyFile)
    ? keyFile
    : join(dirname(ENV_FILE), keyFile);
  const sa = JSON.parse(readFileSync(keyPath, "utf8")) as {
    client_email: string;
    private_key: string;
  };

  // Wrap fetch to log only method + host-less status line, never headers/bodies.
  const logged: FetchLike = async (url, init) => {
    const res = await fetch(url, init);
    const u = new URL(url);
    console.log(
      `HTTP ${res.status} ${init.method ?? "GET"} ${u.host}${u.pathname.replace(/\/spreadsheets\/[^/:]+/, "/spreadsheets/<id>")}`,
    );
    return res;
  };

  const tokens = new ServiceAccountTokenProvider({
    clientEmail: sa.client_email,
    privateKeyPem: sa.private_key,
    fetch: logged,
    now: () => Date.now(),
  });
  const sheets = createGoogleSheets({ spreadsheetId, tokens, fetch: logged });

  const result = await sheets.ensureTabs(SHEET_TAB_SPECS);
  console.log(
    `ensureTabs: created=[${result.created.join(",")}] initialized=[${result.initialized.join(",")}]`,
  );

  const ranges = SHEET_TAB_SPECS.map((s) => `${s.title}!1:1`);
  const got = await sheets.batchGet(ranges);
  SHEET_TAB_SPECS.forEach((spec, i) => {
    console.log(`${spec.title}: ${(got[i]?.values[0] ?? []).join(" | ")}`);
  });
}

main().catch((e: unknown) => {
  if (isSheetsError(e)) {
    console.error(
      `FAILED kind=${e.kind} retryable=${e.retryable} status=${e.status ?? "-"}: ${e.message}`,
    );
  } else {
    console.error(`FAILED: ${e instanceof Error ? e.message : String(e)}`);
  }
  process.exitCode = 1;
});
