import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { JarsError } from "../domain/errors";
import { createServices } from "../services";
import {
  goalProgress,
  isGoalParentEligible,
  jarOf,
  suggestFeedBps,
  toIncomeRule,
} from "./calc";

describe("isGoalParentEligible", () => {
  it("chấp nhận hũ saving và hũ spend Hưởng thụ, Quà & Lễ, Sức khỏe (NFC/NFD/hoa thường)", () => {
    expect(isGoalParentEligible({ kind: "saving", name: "Tăng trưởng" })).toBe(
      true,
    );
    expect(isGoalParentEligible({ kind: "spend", name: "Hưởng thụ" })).toBe(
      true,
    );
    expect(
      isGoalParentEligible({
        kind: "spend",
        name: "  hưởng   thụ ".normalize("NFD"),
      }),
    ).toBe(true);
    expect(isGoalParentEligible({ kind: "spend", name: "Quà & Lễ" })).toBe(
      true,
    );
    expect(isGoalParentEligible({ kind: "spend", name: "Quà lễ" })).toBe(true);
    expect(isGoalParentEligible({ kind: "spend", name: "Quà và Lễ" })).toBe(
      true,
    );
    expect(isGoalParentEligible({ kind: "spend", name: "Sức khỏe" })).toBe(
      true,
    );
    expect(isGoalParentEligible({ kind: "spend", name: "SỨC KHOẺ" })).toBe(
      true,
    );
    expect(
      isGoalParentEligible({
        kind: "spend",
        name: "SỨC KHOẺ".normalize("NFD"),
      }),
    ).toBe(true);
  });

  it("chấp nhận hũ Thiết yếu", () => {
    expect(isGoalParentEligible({ kind: "spend", name: "Thiết yếu" })).toBe(
      true,
    );
    expect(isGoalParentEligible({ kind: "spend", name: "THIẾT YẾU" })).toBe(
      true,
    );
  });

  it("từ chối hũ spend khác hoặc hũ goal", () => {
    expect(isGoalParentEligible({ kind: "spend", name: "Dự phòng" })).toBe(
      false,
    );
    expect(isGoalParentEligible({ kind: "goal", name: "Hưởng thụ" })).toBe(
      false,
    );
    expect(isGoalParentEligible({ kind: "goal", name: "Sức khỏe" })).toBe(
      false,
    );
    expect(isGoalParentEligible({ kind: "goal", name: "Quà & Lễ" })).toBe(
      false,
    );
  });
});

describe("tạo mục tiêu từ hũ Sức khỏe qua core service", () => {
  it("tạo goal với parent Sức khỏe và chia thu nhập theo công thức như Hưởng thụ", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    const db = drizzle(sqlite, { schema });
    migrate(db, { migrationsFolder });
    let seq = 0;
    let clock = 0;
    const svc = createServices(db, {
      origin: "web",
      now: () =>
        new Date(Date.UTC(2026, 10, 18, 5, 0, 0, clock++)).toISOString(),
      newId: () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`,
    });

    const luong = svc.categories.create({ name: "Lương", type: "income" });
    const sucKhoe = svc.jars.create({
      name: "Sức khỏe",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const quaLe = svc.jars.create({
      name: "Quà & Lễ",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tangTruong = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });

    const baoHiem = svc.jars.create({
      name: "Bảo hiểm sức khỏe",
      kind: "goal",
      parentId: sucKhoe.id,
      startDate: "2026-11-01",
      target: 6_000_000,
      deadline: "2027-08-01",
      feedBps: 5000,
    });
    expect(baoHiem.parentId).toBe(sucKhoe.id);

    const quaTet = svc.jars.create({
      name: "Quà Tết",
      kind: "goal",
      parentId: quaLe.id,
      startDate: "2026-11-01",
      target: 4_000_000,
      deadline: "2027-02-01",
      feedBps: 5000,
    });
    expect(quaTet.parentId).toBe(quaLe.id);

    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [
        { jarId: sucKhoe.id, kind: "fixed", value: 1_450_000 },
        { jarId: tangTruong.id, kind: "remainder" },
      ],
    });

    const inc = svc.transactions.create({
      categoryId: luong.id,
      amount: 10_000_000,
      occurredAt: "2026-11-05T09:00:00+07:00",
    });
    const preview = svc.jars.previewAllocation({ txId: inc.id });
    expect(preview.lines).toEqual([
      { jarId: sucKhoe.id, amount: 725_000 },
      { jarId: tangTruong.id, amount: 8_550_000 },
      { jarId: baoHiem.id, amount: 725_000 },
    ]);
    svc.jars.applyAllocation(inc.id, preview.lines);

    const ov = svc.jars.list({ month: "2026-11" });
    const skView = ov.jars.find((j) => j.id === sucKhoe.id);
    expect(skView?.monthIn).toBe(1_450_000);
    expect(skView?.balance).toBe(725_000);
    expect(skView?.children).toHaveLength(1);
    expect(skView?.children[0]?.id).toBe(baoHiem.id);
    expect(skView?.children[0]?.balance).toBe(725_000);
    expect(skView?.children[0]?.status).toBe("active");
  });
});

describe("jarOf", () => {
  it("ưu tiên override trước categoryJar, thiếu cả hai trả null", () => {
    const overrides = new Map([["tx-1", "jar-goal"]]);
    const categoryJars = new Map([
      ["cat-1", "jar-ht"],
      ["cat-2", "jar-ty"],
    ]);

    expect(jarOf("tx-1", "cat-1", overrides, categoryJars)).toBe("jar-goal");
    expect(jarOf("tx-2", "cat-1", overrides, categoryJars)).toBe("jar-ht");
    expect(jarOf("tx-3", "cat-missing", overrides, categoryJars)).toBeNull();

    // Khi override trỏ tới hũ đã xoá/đóng (không có trong openJarIds), rơi về hũ danh mục.
    const open = new Set(["jar-ht", "jar-ty"]);
    expect(jarOf("tx-1", "cat-1", overrides, categoryJars, open)).toBe(
      "jar-ht",
    );
    expect(
      jarOf("tx-1", "cat-missing", overrides, categoryJars, open),
    ).toBeNull();
  });
});

describe("toIncomeRule", () => {
  it("ném JarsError VALIDATION khi lines JSON trong DB bị hỏng", () => {
    expect(() =>
      toIncomeRule({
        id: "00000000-0000-4000-8000-000000000001",
        name: "Hỏng",
        categoryIds: "[]",
        lines: "not-json",
        autoApply: 0,
        sortOrder: 0,
        updatedAt: "2026-11-18T00:00:00.000Z",
        deletedAt: null,
        origin: "web",
      }),
    ).toThrowError(
      expect.objectContaining({ name: JarsError.name, code: "VALIDATION" }),
    );
  });
});

describe("goalProgress", () => {
  it("tính remaining, pct và daysToDeadline chính xác", () => {
    expect(
      goalProgress(8_000_000, 2_000_000, "2027-06-01", "2027-05-01"),
    ).toEqual({
      target: 8_000_000,
      remaining: 6_000_000,
      pct: 25,
      daysToDeadline: 31,
      monthReceived: null,
      feedMonthly: null,
    });
    expect(
      goalProgress(8_000_000, 9_000_000, "2027-05-01", "2027-05-10"),
    ).toEqual({
      target: 8_000_000,
      remaining: 0,
      pct: 112.5,
      daysToDeadline: -9,
      monthReceived: null,
      feedMonthly: null,
    });
  });
});

describe("suggestFeedBps", () => {
  it("gợi ý feed_bps làm tròn lên để kịp hạn theo mức nạp TB hũ mẹ", () => {
    // Cần 8.000.000 trong 6 tháng, hũ mẹ nhận TB 1.400.000/tháng
    // needed / (6 * 1.400.000) = 8.000.000 / 8.400.000 ≈ 0.95238 → 9524 bps
    expect(
      suggestFeedBps({
        target: 8_000_000,
        currentBalance: 0,
        today: "2026-12-01",
        deadline: "2027-06-01",
        averageParentFeed: 1_400_000,
      }),
    ).toBe(9524);
  });

  it("tính từ parentFeeds và số dư hiện có, kẹp tối đa 10000", () => {
    // Thiếu 5.400.000 trong 9 lần nạp, parentFeeds TB = 1.400.000 → 5.400.000 / 12.600.000 = 4286 bps
    expect(
      suggestFeedBps({
        target: 8_000_000,
        currentBalance: 2_600_000,
        remainingFeeds: 9,
        parentFeeds: [1_200_000, 1_600_000, 0],
      }),
    ).toBe(4286);

    // Kẹp trần 10000 khi cần nhiều hơn 100% hũ mẹ
    expect(
      suggestFeedBps({
        target: 20_000_000,
        currentBalance: 0,
        remainingFeeds: 3,
        averageParentFeed: 1_400_000,
      }),
    ).toBe(10_000);
  });

  it("trả 0 khi đã đủ target và null khi thiếu dữ liệu hoặc trễ hạn", () => {
    expect(
      suggestFeedBps({
        target: 5_000_000,
        currentBalance: 5_000_000,
        remainingFeeds: 3,
        averageParentFeed: 1_000_000,
      }),
    ).toBe(0);
    expect(
      suggestFeedBps({
        target: 5_000_000,
        today: "2026-12-01",
        deadline: "2026-12-01",
        averageParentFeed: 1_000_000,
      }),
    ).toBeNull();
    expect(
      suggestFeedBps({
        target: 5_000_000,
        remainingFeeds: 3,
        parentFeeds: [0],
      }),
    ).toBeNull();
  });
});
