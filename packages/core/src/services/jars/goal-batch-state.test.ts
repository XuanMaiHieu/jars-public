import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { jarCategoryId } from "../../domain/ids";
import { createServices } from "../index";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("loadGoalBatchState đồng nhất chi mục tiêu với listJars", () => {
  it("hũ mục tiêu có danh mục gán trực tiếp qua jar_categories cho cùng phần còn thiếu giữa listJars và previewAllocation", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    const db = drizzle(sqlite, { schema });
    migrate(db, { migrationsFolder });

    let seq = 0;
    let clock = 0;
    const nowIso = "2026-11-18T05:00:00.000Z";
    const svc = createServices(db, {
      origin: "web",
      now: () => new Date(Date.parse(nowIso) + clock++).toISOString(),
      newId: () => uuid(++seq),
    });

    const luong = svc.categories.create({ name: "Lương", type: "income" });
    const an = svc.categories.create({ name: "Ăn uống", type: "expense" });
    const spend = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2025-01-01",
    });
    const saving = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2025-01-01",
    });
    const goal = svc.jars.create({
      name: "Bảo hiểm năm",
      kind: "goal",
      parentId: saving.id,
      startDate: "2025-01-01",
      target: 1_000_000,
      deadline: "2025-12-31",
      renewMonths: 12,
      feedBps: 5000,
    });
    svc.jars.saveIncomeRule({
      name: "Mặc định",
      categoryIds: [],
      lines: [{ jarId: saving.id, kind: "remainder" }],
      autoApply: true,
    });
    svc.jars.seedJars([{ jarId: goal.id, amount: 1_500_000 }]);

    // Chèn thẳng jar_categories như dữ liệu đồng bộ mang danh mục vào goal
    db.insert(schema.jarCategories)
      .values({
        id: jarCategoryId(an.id),
        categoryId: an.id,
        jarId: goal.id,
        updatedAt: nowIso,
        deletedAt: null,
        origin: "web",
      })
      .run();

    // Chi 1.2tr ở kỳ 0 theo danh mục (vượt target kỳ 0 nên bị trần 1tr) -> balance 300k, kỳ 1 thiếu 700k
    svc.transactions.create({
      occurredAt: "2025-06-05T10:00:00+07:00",
      categoryId: an.id,
      amount: 1_200_000,
    });
    // Khoản chi 100k cùng danh mục nhưng override sang hũ chi tiêu -> không tính vào goal
    const overridden = svc.transactions.create({
      occurredAt: "2026-11-06T10:00:00+07:00",
      categoryId: an.id,
      amount: 100_000,
    });
    svc.jars.setTransactionJar(overridden.id, spend.id);

    const listedGoal = svc.jars
      .list({ month: "2026-11" })
      .jars.flatMap((j) => [j, ...j.children])
      .find((j) => j.id === goal.id);
    const preview = svc.jars.previewAllocation({
      amount: 2_000_000,
      categoryId: luong.id,
    });
    const previewGoal = preview.goalInputs.find((g) => g.jarId === goal.id);

    expect(listedGoal?.balance).toBe(300_000);
    expect(listedGoal?.progress?.cycles?.missing).toBe(700_000);
    expect(previewGoal?.balance).toBe(300_000);
    expect(previewGoal?.room).toBe(listedGoal?.progress?.cycles?.missing);
    expect(preview.lines.find((l) => l.jarId === goal.id)?.amount).toBe(
      700_000,
    );
  });
});
