/**
 * A restored transaction (same id, deleted_at = null, newer updated_at) must
 * beat its tombstone on the sheet and on other devices (LWW, sync-protocol §soft delete).
 */
import { describe, expect, it } from "vitest";
import { createFakeSheets } from "../sheets/fake-sheets";
import {
  cat,
  type Dev,
  expectConverged,
  makeClock,
  makeDev,
  sheetRecords,
  txn,
} from "./test-support/harness";

async function sync(d: Dev) {
  const r = await d.runner.run({ force: true });
  expect(r.ok).toBe(true);
}

describe("restoreTransaction x sync", () => {
  it("restore after the tombstone reached the sheet: sheet + other device go live again", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock(1000);
    const a = makeDev("web", sheets, clock, { deviceId: "dev-a" });
    const b = makeDev("android", sheets, clock, { deviceId: "dev-b" });
    const c = cat(a, "Ăn");
    const t = txn(a, c.id, 50000);
    await sync(a);
    await sync(b);

    a.svc.transactions.softDelete(t.id);
    await sync(a);
    await sync(b);
    expect(sheetRecords(sheets).txns.rows[0]?.record.deletedAt).not.toBeNull();
    expect(b.svc.transactions.listByMonth("2026-11")).toEqual([]);

    const restored = a.svc.transactions.restore(t.id);
    expect(restored.id).toBe(t.id);
    expect(restored.deletedAt).toBeNull();
    await sync(a);
    const onSheet = sheetRecords(sheets).txns.rows;
    expect(onSheet).toHaveLength(1);
    expect(onSheet[0]?.record.deletedAt).toBeNull();
    expect(onSheet[0]?.record.updatedAt).toBe(restored.updatedAt);

    await sync(b);
    expect(b.svc.transactions.get(t.id).amount).toBe(50000);
    expectConverged(sheets, a, b);
  });

  it("delete on B, delete+restore on A (latest): the restore wins everywhere", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock(1000);
    const a = makeDev("web", sheets, clock, { deviceId: "dev-a" });
    const b = makeDev("android", sheets, clock, { deviceId: "dev-b" });
    const c = cat(a, "Ăn");
    const t = txn(a, c.id, 70000);
    await sync(a);
    await sync(b);

    b.svc.transactions.softDelete(t.id);
    await sync(b);
    a.svc.transactions.softDelete(t.id);
    a.svc.transactions.restore(t.id);
    await sync(a);
    await sync(b);
    await sync(a);

    expect(sheetRecords(sheets).txns.rows[0]?.record.deletedAt).toBeNull();
    expect(b.svc.transactions.get(t.id).amount).toBe(70000);
    expectConverged(sheets, a, b);
  });
});
