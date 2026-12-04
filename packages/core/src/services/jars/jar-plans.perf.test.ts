import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { createServices } from "../index";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("Hiệu năng khoản cố định & mục tiêu định kỳ (PRD-08 §6)", () => {
  it("listJars và previewAllocation dưới 30 ms với 5.000 giao dịch, 20 mục tiêu, skip và khoản cố định", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    const db = drizzle(sqlite, { schema });
    migrate(db, { migrationsFolder });

    let seq = 0;
    let clock = 0;
    const nowIso = "2026-12-15T05:00:00.000Z"; // 2026-12-15 12:00 VN
    const svc = createServices(db, {
      origin: "web",
      now: () => new Date(Date.parse(nowIso) + clock++).toISOString(),
      newId: () => uuid(++seq),
    });

    const luong = svc.categories.create({ name: "Lương", type: "income" });
    const an = svc.categories.create({ name: "Ăn uống", type: "expense" });
    const dv = svc.categories.create({ name: "Dịch vụ", type: "expense" });
    const bh = svc.categories.create({ name: "Bảo hiểm", type: "expense" });

    const ty = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2025-01-01",
    });
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2025-01-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2025-01-01",
    });
    svc.jars.setCategoryJar(an.id, ty.id);
    svc.jars.setCategoryJar(dv.id, ty.id);
    svc.jars.setCategoryJar(bh.id, ht.id);

    svc.jars.saveIncomeRule({
      name: "Mặc định",
      categoryIds: [],
      lines: [
        { jarId: ty.id, kind: "percent", value: 5000 },
        { jarId: ht.id, kind: "percent", value: 2000 },
        { jarId: tt.id, kind: "remainder" },
      ],
      autoApply: true,
    });

    // 20 mục tiêu (10 lặp nhiều kỳ + 10 không lặp)
    const goalIds: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const recurring = i < 10;
      const g = svc.jars.create({
        name: `Mục tiêu ${i + 1}`,
        kind: "goal",
        parentId: i % 2 === 0 ? tt.id : ht.id,
        startDate: "2025-01-01",
        target: 6_000_000,
        deadline: recurring ? "2025-06-30" : "2026-06-30",
        feedMonthly: 500_000,
        ...(recurring ? { renewMonths: 6 } : {}),
      });
      goalIds.push(g.id);
    }

    // 6 khoản cố định trên Thiết yếu
    const bills = Array.from({ length: 6 }, (_, i) =>
      svc.jars.createBill({
        jarId: ty.id,
        name: `Khoản cố định ${i + 1}`,
        amount: 300_000 + i * 50_000,
        dueDay: 5 + i * 3,
        categoryId: dv.id,
        startMonth: "2025-01",
      }),
    );

    // Chèn hàng loạt 5.000 giao dịch chi + override mục tiêu + đánh dấu khoản cố định
    const txValues: (typeof schema.transactions.$inferInsert)[] = [];
    const overrideValues: (typeof schema.jarOverrides.$inferInsert)[] = [];
    for (let i = 0; i < 5_000; i += 1) {
      const year = i < 2500 ? 2025 : 2026;
      const month = String((i % 12) + 1).padStart(2, "0");
      const day = String((i % 28) + 1).padStart(2, "0");
      const txId = uuid(10_000 + i);
      const isGoalSpend = i < 100;
      txValues.push({
        id: txId,
        occurredAt: `${year}-${month}-${day}T10:00:00+07:00`,
        categoryId: isGoalSpend ? bh.id : i % 3 === 0 ? dv.id : an.id,
        amount: 100_000 + (i % 5) * 20_000,
        note: null,
        updatedAt: nowIso,
        deletedAt: null,
        origin: "web",
      });
      const goalId = goalIds[i % goalIds.length];
      if (isGoalSpend && goalId !== undefined) {
        overrideValues.push({
          id: uuid(20_000 + i),
          transactionId: txId,
          jarId: goalId,
          updatedAt: nowIso,
          deletedAt: null,
          origin: "web",
        });
      }
    }
    sqlite.transaction(() => {
      for (let i = 0; i < txValues.length; i += 500) {
        db.insert(schema.transactions)
          .values(txValues.slice(i, i + 500))
          .run();
      }
      db.insert(schema.jarOverrides).values(overrideValues).run();
    })();

    // Skip khoản cố định và mục tiêu lặp
    if (bills[0]) svc.jars.skipBill({ billId: bills[0].id, month: "2026-12" });
    if (bills[1]) svc.jars.skipBill({ billId: bills[1].id, month: "2026-11" });
    // Tạo 1 mục tiêu lặp không có chi rồi skip kỳ 0
    const skippedGoal = svc.jars.create({
      name: "Mục tiêu skip",
      kind: "goal",
      parentId: tt.id,
      startDate: "2025-01-01",
      target: 3_000_000,
      deadline: "2025-06-30",
      feedMonthly: 500_000,
      renewMonths: 6,
    });
    svc.jars.skipGoalCycle({ jarId: skippedGoal.id, cycleIndex: 0 });

    // Warm up
    svc.jars.list({ month: "2026-12" });
    svc.jars.previewAllocation({ amount: 20_000_000, categoryId: luong.id });

    // Lấy lần nhanh nhất trong 3 lần đo để bớt nhiễu khi cả bộ test chạy song song.
    const overview = svc.jars.list({ month: "2026-12" });
    const preview = svc.jars.previewAllocation({
      amount: 20_000_000,
      categoryId: luong.id,
    });
    const listMs = fastestMs(() => svc.jars.list({ month: "2026-12" }));
    const previewMs = fastestMs(() =>
      svc.jars.previewAllocation({ amount: 20_000_000, categoryId: luong.id }),
    );

    expect(overview.jars.length).toBeGreaterThan(0);
    expect(preview.goalInputs.length).toBe(21);
    expect(listMs).toBeLessThan(30);
    expect(previewMs).toBeLessThan(30);
  });
});

/** Thời gian (ms) của lần chạy nhanh nhất trong `runs` lần. */
function fastestMs(run: () => unknown, runs = 3): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    run();
    best = Math.min(best, performance.now() - start);
  }
  return best;
}
