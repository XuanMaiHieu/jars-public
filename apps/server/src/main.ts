import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { LocalDataService } from "@jars/core";
import pkg from "../package.json" with { type: "json" };
import { createApp } from "./app";
import { loadConfig } from "./config";
import { openDatabase } from "./db";
import { createDiscordBot } from "./discord/bot";
import { isDiscordEnabled, loadDiscordConfig } from "./discord/config";
import { createPriceService } from "./prices/price-service";
import { startDailyPriceJob } from "./prices/schedule";
import { createPriceStore } from "./prices/service-store";
import { createServerSyncRunner } from "./sync/create-runner";
import { createSyncScheduler } from "./sync/scheduler";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

// Dev convenience: root .env (never overrides real env, e.g. /etc/jars/env under systemd).
try {
  process.loadEnvFile(join(repoRoot, ".env"));
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
}

const config = loadConfig(process.env, repoRoot);
const database = openDatabase(config.dbPath);

// Sync (S-05): the service-account key is read here, at runtime, and never leaves this process.
const syncRunner =
  config.sheetId !== undefined && config.googleSaKeyFile !== undefined
    ? createServerSyncRunner({
        db: database.db,
        sheetId: config.sheetId,
        keyFile: config.googleSaKeyFile,
      })
    : undefined;
const scheduler = syncRunner
  ? createSyncScheduler({ runner: syncRunner })
  : undefined;

const service = new LocalDataService(database.db, {
  origin: "web",
  ...(syncRunner ? { syncRunner } : {}),
});
const priceStore = createPriceStore({
  service,
  onWrite: () => scheduler?.notifyWrite(),
});
const priceService = createPriceService({
  service,
  store: priceStore,
  fetch: globalThis.fetch,
  now: () => new Date(),
  ...(config.btmcApiKey ? { btmcApiKey: config.btmcApiKey } : {}),
  log: (message) => console.error(`[prices] ${message}`),
});
const dailyPriceJob = startDailyPriceJob({
  refresh: async () => priceService.refresh(),
  ensureBackfill: priceService.ensureBackfill,
  now: () => new Date(),
  setTimeout,
  clearTimeout,
});
const discordConfig = loadDiscordConfig(process.env);
const discordBot = isDiscordEnabled(discordConfig)
  ? createDiscordBot({
      config: discordConfig,
      db: database.db,
      service,
      onWrite: () => scheduler?.notifyWrite(),
    })
  : undefined;

const app = createApp({
  service,
  version: pkg.version,
  pingDb: database.ping,
  clientDist: config.clientDist,
  prices: priceService,
  corsOrigins: config.corsOrigins,
  onWrite: (path) => {
    scheduler?.notifyWrite();
    if (discordBot && /^\/api\/transactions(\/|$)/.test(path)) {
      void discordBot.notifyTransactionWrite().catch(() => {});
    }
  },
  ...(discordBot
    ? {
        onTransactionCreated: (tx) => {
          void discordBot.notifyTransactionCreated(tx).catch(() => {});
        },
        onDiscordTest: () => discordBot.sendTestNotification(),
      }
    : {}),
});

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`Jars server http://localhost:${info.port}`);
  console.log(`  db:   ${config.dbPath}`);
  console.log(`  web:  ${config.clientDist}`);
  console.log(
    `  sync: ${scheduler ? "configured (every 60s, 3s after writes)" : "not configured"}`,
  );
  console.log(
    `  discord: ${discordBot ? (discordConfig.botToken ? "bot + scheduler" : "webhook scheduler") : "not configured"}`,
  );
  scheduler?.start();
  try {
    discordBot?.start();
  } catch (err) {
    console.error(
      `[discord] Khởi động bot lỗi: ${err instanceof Error ? err.name : "unknown"}`,
    );
  }
});

function shutdown() {
  dailyPriceJob.stop();
  discordBot?.stop();
  server.close(() => {
    void (scheduler?.stop() ?? Promise.resolve()).then(() => {
      database.close();
      process.exit(0);
    });
  });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
