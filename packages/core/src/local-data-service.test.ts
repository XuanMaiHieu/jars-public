import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "./db";
import { JarsError } from "./domain/errors";
import type { DataService, SyncResult, SyncStatus } from "./domain/types";
import { LocalDataService } from "./local-data-service";

let db: JarsDb;
let seq: number;
let service: DataService;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function make(
  syncRunner?: ConstructorParameters<typeof LocalDataService>[1]["syncRunner"],
) {
  return new LocalDataService(db, {
    origin: "android",
    now: () => "2026-11-15T00:00:00.000Z",
    newId: () => uuid(++seq),
    ...(syncRunner ? { syncRunner } : {}),
  });
}

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  service = make();
});

describe("LocalDataService", () => {
  it("searches transactions through the public async API", async () => {
    const category = await service.createCategory({
      name: "Ăn uống",
      type: "expense",
      icon: null,
      color: null,
    });
    await service.createTransaction({
      occurredAt: "2026-11-15T09:00:00+07:00",
      categoryId: category.id,
      amount: 50_000,
      note: "Bún bò",
    });
    const result = await service.searchTransactions({ text: "bun 50" });
    expect(result.total).toBe(1);
    expect(result.items[0]?.category.name).toBe("Ăn uống");
  });

  it("round-trips categories and transactions through the async API", async () => {
    const exp = await service.createCategory({
      name: "Ăn uống",
      type: "expense",
      icon: null,
      color: null,
    });
    const inc = await service.createCategory({
      name: "Lương",
      type: "income",
      icon: null,
      color: null,
    });
    const t = await service.createTransaction({
      occurredAt: "2026-10-31T16:30:00Z",
      categoryId: exp.id,
      amount: 50_000,
      note: null,
    });
    await service.createTransaction({
      occurredAt: "2026-10-31T17:00:00Z",
      categoryId: inc.id,
      amount: 1_000_000,
      note: "tháng 11",
    });
    expect(t.occurredAt).toBe("2026-10-31T23:30:00+07:00");
    expect(await service.listTransactions({ month: "2026-10" })).toHaveLength(
      1,
    );
    const noBalance = {
      opening: null,
      closing: null,
      adjustments: 0,
      projected: false,
      startCheckpoint: null,
      loanNet: 0,
      investNet: 0,
    };
    expect(await service.getMonthSummary("2026-10")).toEqual({
      income: 0,
      expense: 50_000,
      balance: -50_000,
      ...noBalance,
    });
    expect(await service.getMonthSummary("2026-11")).toEqual({
      income: 1_000_000,
      expense: 0,
      balance: 1_000_000,
      ...noBalance,
    });

    const u = await service.updateTransaction(t.id, { amount: 60_000 });
    expect(u.amount).toBe(60_000);
    await service.deleteTransaction(t.id);
    expect(await service.listTransactions({ month: "2026-10" })).toEqual([]);

    await service.updateCategory(exp.id, { type: "income" });
    await service.deleteCategory(exp.id);
    expect((await service.listCategories()).map((c) => c.name)).toEqual([
      "Lương",
    ]);
    expect(await service.listCategories({ includeDeleted: true })).toHaveLength(
      2,
    );
  });

  it("checkpoints: CRUD, balance and the month summary fields", async () => {
    const inc = await service.createCategory({
      name: "Lương",
      type: "income",
      icon: null,
      color: null,
    });
    await service.createTransaction({
      occurredAt: "2026-11-05T09:00:00+07:00",
      categoryId: inc.id,
      amount: 1_000,
      note: null,
    });
    expect(await service.getBalance()).toEqual({
      balance: null,
      checkpoint: null,
    });
    const c = await service.createCheckpoint({
      at: "2026-10-31T17:00:00Z", // = 2026-11-01 00:00 VN
      amount: 5_000,
    });
    expect(c).toMatchObject({
      at: "2026-11-01T00:00:00+07:00",
      amount: 5_000,
      note: null,
      origin: "android",
      updatedAt: "2026-11-15T00:00:00.000Z",
      deletedAt: null,
    });
    expect(await service.getBalance()).toEqual({
      balance: 6_000,
      checkpoint: c,
    });
    expect(await service.getMonthSummary("2026-11")).toMatchObject({
      income: 1_000,
      opening: null,
      closing: 6_000,
      adjustments: 0,
      projected: false,
      startCheckpoint: { at: "2026-11-01T00:00:00+07:00", amount: 5_000 },
    });
    expect(await service.getMonthSummary("2026-12")).toMatchObject({
      opening: 6_000,
      closing: 6_000,
      projected: true,
    });
    const c2 = await service.createCheckpoint({
      at: "2026-11-10T08:00:00+07:00",
      amount: 5_500,
      note: "đếm lại",
    });
    expect(await service.listCheckpoints({ month: "2026-11" })).toEqual([
      { ...c2, adjustment: -500 },
      { ...c, adjustment: null },
    ]);
    expect(await service.listCheckpoints({ month: "2026-10" })).toEqual([]);
    expect(await service.listCheckpoints()).toHaveLength(2);
    expect((await service.getMonthSummary("2026-11")).adjustments).toBe(-500);

    const u = await service.updateCheckpoint(c2.id, { amount: 7_000 });
    expect(u.amount).toBe(7_000);
    expect((await service.getBalance()).balance).toBe(7_000);
    await service.deleteCheckpoint(c2.id);
    expect((await service.getBalance()).balance).toBe(6_000);
    await expect(service.deleteCheckpoint(c2.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      service.createCheckpoint({ at: "nope", amount: 1 }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(service.getBalance("nope")).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("rejects with JarsError (not a thrown sync error)", async () => {
    await expect(service.deleteTransaction(uuid(1))).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      service.createCategory({
        name: "",
        type: "expense",
        icon: null,
        color: null,
      }),
    ).rejects.toBeInstanceOf(JarsError);
  });

  it("syncNow rejects with SYNC_NOT_CONFIGURED and status is unconfigured", async () => {
    await expect(service.syncNow()).rejects.toMatchObject({
      code: "SYNC_NOT_CONFIGURED",
    });
    const s = await service.getSyncStatus();
    expect(s.configured).toBe(false);
    expect(s.running).toBe(false);
    expect(s.lastResult).toBeNull();
  });

  it("delegates to an injected syncRunner", async () => {
    const result: SyncResult = {
      ok: true,
      startedAt: "2026-11-15T00:00:00.000Z",
      pulled: 1,
      pushed: 2,
      conflicts: 0,
      durationMs: 5,
      errorCode: null,
      error: null,
    };
    const status: SyncStatus = {
      configured: true,
      running: false,
      lastSyncAt: result.startedAt,
      lastResult: result,
      recentLogs: [],
    };
    const svc = make({
      run: () => Promise.resolve(result),
      status: () => status,
    });
    expect(await svc.syncNow()).toEqual(result);
    expect(await svc.getSyncStatus()).toEqual(status);
  });

  it("round-trips jars, income rules, allocation and transfers through async API", async () => {
    const inc = await service.createCategory({
      name: "Lương",
      type: "income",
      icon: null,
      color: null,
    });
    const exp = await service.createCategory({
      name: "Ăn uống",
      type: "expense",
      icon: null,
      color: null,
    });
    await service.createCheckpoint({
      at: "2026-11-01T00:00:00+07:00",
      amount: 10_000_000,
    });
    const ty = await service.createJar({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = await service.createJar({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    await service.setCategoryJar(exp.id, ty.id);
    await service.seedJars([{ jarId: ty.id, amount: 5_000_000 }]);
    const rule = await service.saveIncomeRule({
      name: "Mặc định",
      categoryIds: [],
      lines: [
        { jarId: ty.id, kind: "fixed", value: 3_000_000 },
        { jarId: tt.id, kind: "remainder" },
      ],
    });
    expect(await service.listIncomeRules()).toHaveLength(1);

    const salary = await service.createTransaction({
      occurredAt: "2026-11-05T09:00:00+07:00",
      categoryId: inc.id,
      amount: 8_000_000,
      note: null,
    });
    expect(await service.listUnallocatedIncome()).toHaveLength(1);
    const preview = await service.previewAllocation({ txId: salary.id });
    expect(preview.ruleId).toBe(rule.id);
    await service.applyAllocation(salary.id, preview.lines);
    expect(await service.listUnallocatedIncome()).toEqual([]);

    await service.transferBetweenJars({
      fromJarId: tt.id,
      toJarId: ty.id,
      amount: 500_000,
      note: null,
    });
    const ov = await service.listJars({ month: "2026-11" });
    expect(ov.jars.find((j) => j.id === ty.id)?.balance).toBe(8_500_000);
    expect(ov.jars.find((j) => j.id === tt.id)?.balance).toBe(4_500_000);
    expect(ov.unallocated).toBe(5_000_000);

    await service.reorderJars([tt.id, ty.id]);
    const ovReordered = await service.listJars({ month: "2026-11" });
    expect(ovReordered.jars.map((j) => j.id)).toEqual([tt.id, ty.id]);
  });
});
