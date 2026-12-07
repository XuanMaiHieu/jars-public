import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import type { JarsDb } from "../../db";
import type { JarView } from "../../domain/types";
import { createServices } from "../index";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function sumOpenJars(views: readonly JarView[]): number {
  let total = 0;
  for (const j of views) {
    total += j.balance + sumOpenJars(j.children);
  }
  return total;
}

function setupFixture() {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  const db: JarsDb = d;

  let seq = 0;
  let clock = 0;
  const svc = createServices(db, {
    origin: "web",
    now: () => new Date(Date.UTC(2026, 11, 6, 5, 0, 0, clock++)).toISOString(),
    newId: () => uuid(++seq),
  });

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

  return { svc, ht, goal, quanAo };
}

describe("Đóng mục tiêu sạch sổ (ADR 26 — Hướng 2)", () => {
  it("đóng mục tiêu có tiền dư: chỉ sinh đúng 1 dòng hoàn dư +1.100.000 về hũ mẹ, không thả rơi -900.000", () => {
    const { svc, ht, goal, quanAo } = setupFixture();
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 900_000,
      note: "Mua quần áo",
    });
    svc.jars.setTransactionJar(tx.id, goal.id);

    const closed = svc.jars.update(goal.id, { status: "closed" });
    expect(closed.status).toBe("closed");

    const ov = svc.jars.list({ month: "2026-12" });
    const htView = ov.jars.find((j) => j.id === ht.id);
    expect(htView?.balance).toBe(4_100_000);
    expect(htView?.monthSpent).toBe(0);
    expect(ov.uncategorizedSpend.amount).toBe(0);
    expect(sumOpenJars(ov.jars) + (ov.unallocated ?? 0)).toBe(ov.balance);

    const htDetail = svc.jars.get(ht.id, { month: "2026-12" });
    expect(htDetail.transactions).toEqual([]);
    expect(
      htDetail.entries.map((e) => ({ kind: e.kind, amount: e.amount })),
    ).toEqual([
      { kind: "transfer", amount: 1_100_000 },
      { kind: "transfer", amount: -2_000_000 },
      { kind: "seed", amount: 5_000_000 },
    ]);

    const goalDetail = svc.jars.get(goal.id, { month: "2026-12" });
    expect(goalDetail.balance).toBe(0);
    expect(goalDetail.totalSpent).toBe(900_000);
    expect(goalDetail.transactions.map((t) => t.amount)).toEqual([900_000]);
  });

  it("đóng mục tiêu đã chi hết (balance = 0): không sinh bút toán chuyển dư thừa", () => {
    const { svc, ht, goal, quanAo } = setupFixture();
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 2_000_000,
    });
    svc.jars.setTransactionJar(tx.id, goal.id);

    const beforeCount = svc.jars.get(ht.id, { month: "2026-12" }).entries
      .length;
    svc.jars.update(goal.id, { status: "closed" });
    const htDetail = svc.jars.get(ht.id, { month: "2026-12" });
    expect(htDetail.entries.length).toBe(beforeCount);
    expect(htDetail.balance).toBe(3_000_000);
  });

  it("đóng mục tiêu chi vượt số đã nạp: chỉ sinh 1 dòng bù phần vượt -200.000 từ hũ mẹ", () => {
    const { svc, ht, goal, quanAo } = setupFixture();
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 2_200_000,
    });
    svc.jars.setTransactionJar(tx.id, goal.id);

    svc.jars.update(goal.id, { status: "closed" });
    const htDetail = svc.jars.get(ht.id, { month: "2026-12" });
    expect(htDetail.balance).toBe(2_800_000);
    expect(htDetail.entries[0]?.amount).toBe(-200_000);
    expect(svc.jars.get(goal.id, { month: "2026-12" }).balance).toBe(0);
  });

  it("đóng mục tiêu mồ côi (mẹ đã bị xoá): release phần dư về Chưa chia", () => {
    const { svc, ht, goal, quanAo } = setupFixture();
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 900_000,
    });
    svc.jars.setTransactionJar(tx.id, goal.id);

    const backup = svc.jars.create({
      name: "Dự phòng",
      kind: "spend",
      startDate: "2026-12-01",
    });
    svc.jars.softDelete(ht.id, {
      balanceTo: backup.id,
      categoriesTo: backup.id,
    });

    svc.jars.update(goal.id, { status: "closed" });
    const ov = svc.jars.list({ month: "2026-12" });
    expect(ov.unallocated).toBe(1_100_000);
    expect(sumOpenJars(ov.jars) + (ov.unallocated ?? 0)).toBe(ov.balance);
  });

  it("mở lại mục tiêu sau khi đóng: bắt đầu lại từ 0 đ với lịch sử chi 900.000 còn nguyên", () => {
    const { svc, goal, quanAo } = setupFixture();
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 900_000,
    });
    svc.jars.setTransactionJar(tx.id, goal.id);

    svc.jars.update(goal.id, { status: "closed" });
    svc.jars.update(goal.id, { status: "active" });

    const goalDetail = svc.jars.get(goal.id, { month: "2026-12" });
    expect(goalDetail.balance).toBe(0);
    expect(goalDetail.transactions.map((t) => t.amount)).toEqual([900_000]);
  });

  it("xoá mềm mục tiêu sau khi đóng hoặc sửa/xoá giao dịch cũ trong hũ đóng đều giữ nguyên bất biến tổng tiền", () => {
    const { svc, ht, goal, quanAo } = setupFixture();
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 900_000,
    });
    svc.jars.setTransactionJar(tx.id, goal.id);
    svc.jars.update(goal.id, { status: "closed" });

    // Sửa giao dịch cũ trong hũ đã đóng
    svc.transactions.update(tx.id, { amount: 1_000_000 });
    let ov = svc.jars.list({ month: "2026-12" });
    expect(ov.balance).toBe(4_000_000);
    expect(svc.jars.get(goal.id, { month: "2026-12" }).balance).toBe(-100_000);
    expect(ov.jars.find((j) => j.id === ht.id)?.balance).toBe(4_100_000);

    // Xoá mềm mục tiêu đã đóng → bù phần chi rơi về Hưởng thụ và giữ nguyên bất biến
    svc.jars.softDelete(goal.id, { balanceTo: ht.id });
    ov = svc.jars.list({ month: "2026-12" });
    expect(ov.jars.find((j) => j.id === ht.id)?.balance).toBe(4_000_000);
    expect(ov.unallocated).toBe(0);
    expect(sumOpenJars(ov.jars) + (ov.unallocated ?? 0)).toBe(ov.balance);
  });

  it("list trả về closedGoals tách khỏi jars mở, sắp xếp mới đóng nhất trước và giữ nguyên bất biến", () => {
    const { svc, ht, goal, quanAo } = setupFixture();
    const goal2 = svc.jars.create({
      name: "Đổi điện thoại",
      kind: "goal",
      parentId: ht.id,
      target: 3_000_000,
      deadline: "2027-06-01",
      startDate: "2026-12-01",
      feedBps: 1000,
    });
    svc.jars.transferBetweenJars({
      fromJarId: ht.id,
      toJarId: goal2.id,
      amount: 500_000,
      occurredAt: "2026-12-05T10:00:00+07:00",
    });

    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 900_000,
    });
    svc.jars.setTransactionJar(tx.id, goal.id);

    svc.jars.update(goal2.id, { status: "closed" });
    svc.jars.update(goal.id, { status: "closed" });

    const ov = svc.jars.list({ month: "2026-12" });
    expect(ov.jars.find((j) => j.id === ht.id)?.children).toEqual([]);
    expect(ov.closedGoals?.map((g) => g.id)).toEqual([goal.id, goal2.id]);
    const closedGoal1 = ov.closedGoals?.[0];
    expect(closedGoal1?.balance).toBe(0);
    expect(closedGoal1?.totalSpent).toBe(900_000);
    expect(closedGoal1?.totalIn).toBe(2_000_000);
    expect(closedGoal1?.monthSpent).toBe(900_000);
    expect(sumOpenJars(ov.jars) + (ov.unallocated ?? 0)).toBe(ov.balance);
  });

  it("get chi tiết mục tiêu đã đóng trả đúng totalIn, totalSpent, monthSpent, monthIn và monthOut", () => {
    const { svc, goal, quanAo } = setupFixture();
    const tx = svc.transactions.create({
      occurredAt: "2026-12-06T11:48:00+07:00",
      categoryId: quanAo.id,
      amount: 900_000,
    });
    svc.jars.setTransactionJar(tx.id, goal.id);
    svc.jars.update(goal.id, { status: "closed" });

    const detail = svc.jars.get(goal.id, { month: "2026-12" });
    expect(detail.status).toBe("closed");
    expect(detail.balance).toBe(0);
    expect(detail.totalIn).toBe(2_000_000);
    expect(detail.totalSpent).toBe(900_000);
    expect(detail.monthSpent).toBe(900_000);
    expect(detail.monthIn).toBe(2_000_000);
    expect(detail.monthOut).toBe(2_000_000);
  });
});
