import { isAbsolute, resolve } from "node:path";

export const DEFAULT_PORT = 8787;
export const DEFAULT_DB_PATH = "data/jars.db";
export const DEFAULT_CLIENT_DIST = "apps/client/dist";

export interface ServerConfig {
  port: number;
  /** Absolute path (or `:memory:`). */
  dbPath: string;
  /** Absolute path of the Expo web export. */
  clientDist: string;
  /** Google Sheet id; sync (S-05) is "not configured" while this is unset. */
  sheetId: string | undefined;
  /** Path of the service-account JSON; read lazily by the sync engine, never here. */
  googleSaKeyFile: string | undefined;
  /** Dev only: origins allowed to call /api cross-origin (e.g. Expo web dev server). Empty in production. */
  corsOrigins: string[];
  btmcApiKey: string | undefined;
}

type Env = Record<string, string | undefined>;

function nonEmpty(v: string | undefined): string | undefined {
  const t = v?.trim();
  return t ? t : undefined;
}

function resolveFromRoot(root: string, p: string): string {
  return isAbsolute(p) ? p : resolve(root, p);
}

/** Reads config from env. Never throws for missing optional sync settings. */
export function loadConfig(env: Env, repoRoot: string): ServerConfig {
  const rawPort = nonEmpty(env.PORT);
  const port = rawPort === undefined ? DEFAULT_PORT : Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT không hợp lệ: "${rawPort}"`);
  }
  const dbPath = nonEmpty(env.DB_PATH) ?? DEFAULT_DB_PATH;
  const clientDist = nonEmpty(env.CLIENT_DIST) ?? DEFAULT_CLIENT_DIST;
  const keyFile = nonEmpty(env.GOOGLE_SA_KEY_FILE);
  return {
    port,
    dbPath: dbPath === ":memory:" ? dbPath : resolveFromRoot(repoRoot, dbPath),
    clientDist: resolveFromRoot(repoRoot, clientDist),
    sheetId: nonEmpty(env.SHEET_ID),
    corsOrigins: (nonEmpty(env.CORS_ORIGINS) ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s !== ""),
    btmcApiKey: nonEmpty(env.BTMC_API_KEY),
    googleSaKeyFile:
      keyFile === undefined ? undefined : resolveFromRoot(repoRoot, keyFile),
  };
}

/** Whether both sync settings are present (lazy check; values are not validated here). */
export function isSyncConfigured(config: ServerConfig): boolean {
  return config.sheetId !== undefined && config.googleSaKeyFile !== undefined;
}
