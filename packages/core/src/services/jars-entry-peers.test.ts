import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { createServices } from "./index";

let db: JarsDb;
let seq: number;
let nowMs: number;
let svc: ReturnType<typeof createServices>;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  nowMs = Date.UTC(2026, 11, 1, 3, 11, 0, 100); // 10:11:00.100 +07:00
  svc = createServices(db, {
    origin: "web",
    now: () => new Date(nowMs++).toISOString(),
    newId: () => uuid(++seq),
  });
});

describe("JarDetail.entryPeers", () => {
  it("không liệt kê dòng cùng hũ làm peer của allocate", () => {
    const luong = svc.categories.create({ name: "Lương", type: "income" });
    const jar = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      icon: "home",
      color: "#000000",
      startDate: "2026-12-01",
    });
    const income = svc.transactions.create({
      categoryId: luong.id,
      amount: 100,
      occurredAt: "2026-12-05T09:00:00+07:00",
    });
    db.insert(schema.jarEntries)
      .values([
        {
          id: uuid(100),
          jarId: jar.id,
          kind: "allocate",
          amount: 40,
          occurredAt: income.occurredAt,
          sourceTxId: income.id,
          transferGroup: null,
          note: null,
          updatedAt: income.updatedAt,
          deletedAt: null,
          origin: "web",
        },
        {
          id: uuid(101),
          jarId: jar.id,
          kind: "allocate",
          amount: 60,
          occurredAt: income.occurredAt,
          sourceTxId: income.id,
          transferGroup: null,
          note: null,
          updatedAt: income.updatedAt,
          deletedAt: null,
          origin: "web",
        },
      ])
      .run();

    const detail = svc.jars.get(jar.id, { month: "2026-12" });
    expect(
      detail.entries
        .filter((entry) => entry.kind === "allocate")
        .every((entry) => detail.entryPeers[entry.id] === undefined),
    ).toBe(true);
  });

  it("trả về đối ứng cho transfer, allocate (nhiều hũ + mục tiêu), và tách đúng đợt seed", () => {
    const luong = svc.categories.create({ name: "Lương IT", type: "income" });
    const ty = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      icon: "home",
      color: "#67D4F0",
      startDate: "2026-12-01",
    });
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      icon: "celebration",
      color: "#F7B267",
      startDate: "2026-12-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      icon: "potted_plant",
      color: "#5ED39A",
      startDate: "2026-12-01",
    });
    const goal = svc.jars.create({
      name: "Đồng hồ",
      kind: "goal",
      parentId: ht.id,
      target: 8_000_000,
      deadline: "2027-06-01",
      feedBps: 2000,
      startDate: "2026-12-01",
    });

    // Đợt seed 1 (cùng 1 lần gọi seedJars -> chung occurredAt & updatedAt)
    nowMs = Date.UTC(2026, 11, 1, 3, 11, 0, 200);
    svc.jars.seedJars([
      { jarId: ty.id, amount: 6_000_000 },
      { jarId: ht.id, amount: 3_000_000 },
      { jarId: tt.id, amount: 79_388_257 },
    ]);

    // Đợt seed 2 cùng giây (occurredAt trùng tới giây) nhưng khác mili-giây updatedAt -> KHÔNG được trộn vào đợt 1
    nowMs = Date.UTC(2026, 11, 1, 3, 11, 0, 850);
    svc.jars.seedJars([{ jarId: ht.id, amount: 500_000 }]);

    // Chuyển tiền từ Thiết yếu sang Tăng trưởng
    nowMs = Date.UTC(2026, 11, 1, 3, 12, 0, 0);
    const xfer = svc.jars.transferBetweenJars({
      fromJarId: ty.id,
      toJarId: tt.id,
      amount: 10_000,
      note: "Điều chỉnh",
    });

    // Chia khoản thu vào Thiết yếu + Hưởng thụ + Tăng trưởng + Đồng hồ
    const income = svc.transactions.create({
      categoryId: luong.id,
      amount: 10_000_000,
      occurredAt: "2026-12-05T09:00:00+07:00",
    });
    svc.jars.applyAllocation(income.id, [
      { jarId: ty.id, amount: 5_000_000 },
      { jarId: ht.id, amount: 1_600_000 },
      { jarId: goal.id, amount: 400_000 },
      { jarId: tt.id, amount: 3_000_000 },
    ]);

    const ttDetail = svc.jars.get(tt.id, { month: "2026-12" });
    const seedEntry = ttDetail.entries.find((e) => e.kind === "seed");
    const xferEntry = ttDetail.entries.find((e) => e.kind === "transfer");
    const allocEntry = ttDetail.entries.find((e) => e.kind === "allocate");

    expect(seedEntry).toBeDefined();
    expect(xferEntry).toBeDefined();
    expect(allocEntry).toBeDefined();

    // Seed đợt 1 chỉ gồm Thiết yếu + Hưởng thụ (không dính seed đợt 2 của Hưởng thụ)
    expect(ttDetail.entryPeers[seedEntry?.id ?? ""]).toEqual([
      {
        jarId: ty.id,
        amount: 6_000_000,
        jarName: "Thiết yếu",
        jarIcon: "home",
        jarColor: "#67D4F0",
      },
      {
        jarId: ht.id,
        amount: 3_000_000,
        jarName: "Hưởng thụ",
        jarIcon: "celebration",
        jarColor: "#F7B267",
      },
    ]);

    // Transfer đối ứng
    expect(ttDetail.entryPeers[xferEntry?.id ?? ""]).toEqual([
      {
        jarId: ty.id,
        amount: -10_000,
        jarName: "Thiết yếu",
        jarIcon: "home",
        jarColor: "#67D4F0",
      },
    ]);
    const tyDetail = svc.jars.get(ty.id, { month: "2026-12" });
    const tyXferOut = xfer.entries[0];
    expect(tyDetail.entryPeers[tyXferOut?.id ?? ""]?.[0]).toMatchObject({
      jarId: tt.id,
      amount: 10_000,
      jarName: "Tăng trưởng",
    });

    // Allocate đối ứng gồm 3 hũ còn lại theo sortOrder
    const allocPeers = ttDetail.entryPeers[allocEntry?.id ?? ""] ?? [];
    expect(allocPeers.map((p) => [p.jarId, p.amount])).toEqual([
      [ty.id, 5_000_000],
      [ht.id, 1_600_000],
      [goal.id, 400_000],
    ]);
  });
});
