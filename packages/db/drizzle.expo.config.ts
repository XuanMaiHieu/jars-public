import { defineConfig } from "drizzle-kit";

// Same schema/out as drizzle.config.ts, plus `driver: "expo"` so drizzle-kit
// also emits migrations/migrations.js for the Expo migrator (ADR 13).
export default defineConfig({
  dialect: "sqlite",
  driver: "expo",
  schema: "./src/schema.ts",
  out: "./migrations",
  strict: true,
  verbose: true,
});
