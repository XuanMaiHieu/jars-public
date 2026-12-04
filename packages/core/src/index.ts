import { type RecordOrigin, TABLES, type TableName } from "@jars/db";

export const APP_NAME = "Jars";
export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

export function isSyncedTable(table: TableName): boolean {
  return (
    table === TABLES.CATEGORIES ||
    table === TABLES.TRANSACTIONS ||
    table === TABLES.BALANCE_CHECKPOINTS
  );
}

export function isValidOrigin(origin: string): origin is RecordOrigin {
  return origin === "web" || origin === "android" || origin === "import";
}

export * from "./budgets";
export * from "./db";
export * from "./domain";
export * from "./investments";
export * from "./jars";
export * from "./legacy-migration";
export * from "./loans";
export * from "./local-data-service";
export * from "./money";
export * from "./search";
export * from "./services";
export * from "./sheets";
export * from "./stats";
export * from "./sync";
export * from "./time";
