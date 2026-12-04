import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getMeta,
  LEGACY_THANG_CU_CATEGORY_ID,
  META_MIGRATION_THANG_CU,
  migratedCheckpointId,
} from "@jars/core";
import { balanceCheckpoints, categories, transactions } from "@jars/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openDatabase } from "./db";

let dir: string | undefined;
afterEach(() => {
  vi.restoreAllMocks();
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

describe("openDatabase", () => {
  it("runs the 'Tháng cũ' → checkpoint migration once, on open (before any sync)", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    dir = mkdtempSync(join(tmpdir(), "jars-db-"));
    const path = join(dir, "jars.db");

    // v1 data (as on prod) written by an older build
    const first = openDatabase(path);
    expect(getMeta(first.db, META_MIGRATION_THANG_CU)).toBeNull(); // empty DB
    first.db
      .insert(categories)
      .values({
        id: LEGACY_THANG_CU_CATEGORY_ID,
        name: "Tháng cũ",
        type: "income",
        updatedAt: "2026-11-01T00:00:00.000Z",
        origin: "import",
      })
      .run();
    const txId = "00000000-0000-4000-8000-000000000500";
    first.db
      .insert(transactions)
      .values({
        id: txId,
        occurredAt: "2026-11-01T00:00:00+07:00",
        categoryId: LEGACY_THANG_CU_CATEGORY_ID,
        amount: 134_137_924,
        updatedAt: "2026-11-01T01:00:00.000Z",
        origin: "web",
      })
      .run();
    first.close();

    const second = openDatabase(path);
    const cps = second.db.select().from(balanceCheckpoints).all();
    expect(cps).toMatchObject([
      {
        id: migratedCheckpointId(txId),
        at: "2026-11-01T00:00:00+07:00",
        amount: 134_137_924,
      },
    ]);
    expect(getMeta(second.db, META_MIGRATION_THANG_CU)).not.toBeNull();
    second.close();

    const third = openDatabase(path); // flagged: nothing more
    expect(third.db.select().from(balanceCheckpoints).all()).toEqual(cps);
    third.close();
  });
});
