import { createServices, type JarsDb } from "@jars/core";
import * as schema from "@jars/db";
import { jarEntries } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { cleanupClosedGoalCompensations } from "./cleanup-closed-goal-comp";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function openTestDb() {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  const db: JarsDb = d;

  let seq = 0;
  let clock = 0;
  const nowFn = () =>
    new Date(Date.UTC(2026, 11, 6, 5, 0, 0, clock++)).toISOString();
  const svc = createServices(db, {
    origin: "web",
    now: nowFn,
    newId: () => uuid(++seq),
  });
  return { db, svc, nowFn, close: () => sqlite.close() };
}

describe("cleanupClosedGoalCompensations", () => {
  it("dry-run phát hiện đúng cặp bù ±900k kiểu cũ và --apply soft-delete sạch sẽ, balance = 0", () => {
    const { db, svc, close } = openTestDb();
    const quanAo = svc.categories.create({ name: "Quần áo", type: "expense" });
    svc.checkpoints.create({
      at: "2026-12-01T00:00:00+07:00",
      amount: 5_000_000,
    });
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-12-01",
    });
    svc.jars.seedJars([{ jarId: ht.id, amount: 5_000_000 }]);
    svc.jars.setCategoryJar(quanAo.id, ht.id);

    const goal = svc.jars.create({
      name: "Mua quần áo",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-12-04",
      target: 2_000_000,
      deadline: "2026-12-31",
      feedBps: 1_000,
    });
    svc.jars.transferBetweenJars({
      fromJarId: ht.id,
      toJarId: goal.id,
      amount: 2_000_000,
      occurredAt: "2026-12-04T11:53:00+07:00",
      note: "Chuyển trước cho Mua quần áo",
    });
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 900_000,
      note: "Mua quần áo",
    });
    svc.jars.setTransactionJar(tx.id, goal.id);

    // Mô phỏng trạng thái đóng kiểu cũ (đã hoàn dư 1.1M + thêm cặp bù 900k)
    svc.jars.update(goal.id, { status: "closed" });
    const compGroup = uuid(990);
    const compStamp = "2026-12-06T05:00:53.013Z";
    const compOccurred = "2026-12-06T12:00:53+07:00";
    db.insert(jarEntries)
      .values([
        {
          id: uuid(991),
          jarId: goal.id,
          kind: "transfer",
          amount: -900_000,
          occurredAt: compOccurred,
          sourceTxId: null,
          transferGroup: compGroup,
          note: "Đóng mục tiêu Mua quần áo",
          updatedAt: compStamp,
          deletedAt: null,
          origin: "web",
        },
        {
          id: uuid(992),
          jarId: ht.id,
          kind: "transfer",
          amount: 900_000,
          occurredAt: compOccurred,
          sourceTxId: null,
          transferGroup: compGroup,
          note: "Đóng mục tiêu Mua quần áo",
          updatedAt: compStamp,
          deletedAt: null,
          origin: "web",
        },
      ])
      .run();

    // Dry-run không làm thay đổi DB
    const dry = cleanupClosedGoalCompensations(db, { apply: false });
    expect(dry.applied).toBe(false);
    expect(dry.candidates).toHaveLength(1);
    expect(dry.candidates[0]?.amount).toBe(900_000);

    // Apply soft-delete cặp bù 900k
    const applied = cleanupClosedGoalCompensations(db, { apply: true });
    expect(applied.applied).toBe(true);
    expect(applied.candidates).toHaveLength(1);

    expect(svc.jars.get(goal.id, { month: "2026-12" }).balance).toBe(0);
    const htDetail = svc.jars.get(ht.id, { month: "2026-12" });
    expect(htDetail.balance).toBe(4_100_000);
    expect(
      htDetail.entries.map((e) => ({ kind: e.kind, amount: e.amount })),
    ).toEqual([
      { kind: "transfer", amount: 1_100_000 },
      { kind: "transfer", amount: -2_000_000 },
      { kind: "seed", amount: 5_000_000 },
    ]);

    const liveEntriesCount = db
      .select()
      .from(jarEntries)
      .where(isNull(jarEntries.deletedAt))
      .all().length;
    const allEntriesCount = db
      .select()
      .from(jarEntries)
      .where(eq(jarEntries.kind, "transfer"))
      .all().length;
    expect(allEntriesCount).toBeGreaterThan(liveEntriesCount - 1);

    // Chạy lại lần nữa phải no-op
    const second = cleanupClosedGoalCompensations(db, { apply: true });
    expect(second.candidates).toHaveLength(0);
    close();
  });

  it("không đụng tới mục tiêu đã đóng sạch theo rule mới ADR 26", () => {
    const { db, svc, close } = openTestDb();
    const quanAo = svc.categories.create({ name: "Quần áo", type: "expense" });
    svc.checkpoints.create({
      at: "2026-12-01T00:00:00+07:00",
      amount: 5_000_000,
    });
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-12-01",
    });
    svc.jars.seedJars([{ jarId: ht.id, amount: 5_000_000 }]);
    svc.jars.setCategoryJar(quanAo.id, ht.id);

    const goal = svc.jars.create({
      name: "Mua quần áo",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-12-04",
      target: 2_000_000,
      deadline: "2026-12-31",
      feedBps: 1_000,
    });
    svc.jars.transferBetweenJars({
      fromJarId: ht.id,
      toJarId: goal.id,
      amount: 2_000_000,
      occurredAt: "2026-12-04T11:53:00+07:00",
    });
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 900_000,
    });
    svc.jars.setTransactionJar(tx.id, goal.id);
    svc.jars.update(goal.id, { status: "closed" });

    const res = cleanupClosedGoalCompensations(db, { apply: true });
    expect(res.candidates).toHaveLength(0);
    expect(svc.jars.get(goal.id, { month: "2026-12" }).balance).toBe(0);
    close();
  });
});
