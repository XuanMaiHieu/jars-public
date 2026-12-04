import { TABLES } from "@jars/db";
import { describe, expect, it } from "vitest";
import {
  APP_NAME,
  DEFAULT_TIMEZONE,
  isSyncedTable,
  isValidOrigin,
} from "./index";

describe("@jars/core", () => {
  it("identifies synced vs local tables using @jars/db types", () => {
    expect(APP_NAME).toBe("Jars");
    expect(DEFAULT_TIMEZONE).toBe("Asia/Ho_Chi_Minh");
    expect(isSyncedTable(TABLES.CATEGORIES)).toBe(true);
    expect(isSyncedTable(TABLES.TRANSACTIONS)).toBe(true);
    expect(isSyncedTable(TABLES.BALANCE_CHECKPOINTS)).toBe(true);
    expect(isSyncedTable(TABLES.META)).toBe(false);
  });

  it("validates record origins", () => {
    expect(isValidOrigin("web")).toBe(true);
    expect(isValidOrigin("android")).toBe(true);
    expect(isValidOrigin("import")).toBe(true);
    expect(isValidOrigin("unknown")).toBe(false);
  });
});
