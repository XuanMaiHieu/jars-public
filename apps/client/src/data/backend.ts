export type BackendKind = "http" | "local";

/** Web talks to apps/server over HTTP; every other platform owns a local SQLite DB. */
export function backendFor(platformOs: string): BackendKind {
  return platformOs === "web" ? "http" : "local";
}

/** Chỉ client HTTP (web) mới gọi được `/api/investment-prices*`; Android đọc giá qua đồng bộ. */
export function canRefreshPricesFor(platformOs: string): boolean {
  return backendFor(platformOs) === "http";
}

export const DEFAULT_DEV_API_URL = "http://localhost:8787";

/**
 * Base URL of apps/server for the web client.
 * - `EXPO_PUBLIC_API_URL` wins when set (any mode).
 * - dev: `http://localhost:8787` (the server is a different origin than Metro's :8081)
 * - production: same origin as the page (the server serves the web build).
 */
export function resolveApiBaseUrl(opts: {
  envUrl: string | undefined;
  dev: boolean;
  origin: string | undefined;
}): string {
  const env = opts.envUrl?.trim();
  if (env) return env.replace(/\/+$/, "");
  if (opts.dev) return DEFAULT_DEV_API_URL;
  return opts.origin ?? "";
}
