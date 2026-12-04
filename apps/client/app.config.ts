import { readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { parseEnv } from "node:util";
import type { ExpoConfig } from "expo/config";

/**
 * Sync credentials for the Android APK only (ADR 5, sync-protocol §5).
 *
 * `extra.sync` is added ONLY when `JARS_EMBED_SYNC=1`, which the APK build
 * script sets. `build:web` and dev web never set it, so the public web bundle
 * cannot contain the service-account key (`pnpm check:web-secrets` guards that).
 */
export interface EmbeddedSyncConfig {
  sheetId: string;
  clientEmail: string;
  privateKey: string;
}

const repoRoot = resolve(__dirname, "../..");

/**
 * Values of the repo-root `.env`, read without touching `process.env`.
 * expo-constants' Gradle script swaps `process.env` for a plain copy before
 * evaluating this file, so `process.loadEnvFile` (which writes the real
 * environment) was invisible there and the APK got no `extra.sync`.
 */
function readRootEnv(): Record<string, string | undefined> {
  try {
    return parseEnv(readFileSync(resolve(repoRoot, ".env"), "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return {};
  }
}

function readEmbeddedSync(): EmbeddedSyncConfig {
  const env = { ...readRootEnv(), ...process.env }; // the real environment wins
  const sheetId = env.SHEET_ID?.trim();
  const keyFile = env.GOOGLE_SA_KEY_FILE?.trim();
  if (!sheetId || !keyFile) {
    throw new Error(
      "JARS_EMBED_SYNC=1 cần SHEET_ID và GOOGLE_SA_KEY_FILE trong .env gốc repo",
    );
  }
  const path = isAbsolute(keyFile) ? keyFile : resolve(repoRoot, keyFile);
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    // Never echo the file content or parser message (could quote the key).
    throw new Error("Không đọc được GOOGLE_SA_KEY_FILE (JSON service account)");
  }
  const rec = (parsed ?? {}) as Record<string, unknown>;
  const clientEmail = rec.client_email;
  const privateKey = rec.private_key;
  if (typeof clientEmail !== "string" || typeof privateKey !== "string") {
    throw new Error("GOOGLE_SA_KEY_FILE thiếu client_email / private_key");
  }
  return { sheetId, clientEmail, privateKey };
}

// `newArchEnabled` is still read by prebuild but is no longer in the ExpoConfig type.
const config: ExpoConfig & { newArchEnabled: boolean } = {
  name: "Jars",
  slug: "jars",
  scheme: "jars",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  newArchEnabled: true,
  android: {
    package: "com.hieu.jars",
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      // Khớp màu `navy` trong BRAND_COLORS của @jars/ui (brand.ts).
      backgroundColor: "#0F2D52",
    },
  },
  web: {
    bundler: "metro",
    output: "single",
    favicon: "./public/favicon.svg",
  },
  plugins: [
    "expo-router",
    "expo-font",
    "expo-background-task",
    "./plugins/with-okhttp-ipv4-first",
  ],
  experiments: {
    typedRoutes: false,
  },
  ...(process.env.JARS_EMBED_SYNC === "1"
    ? { extra: { sync: readEmbeddedSync() } }
    : {}),
};

export default config;
