import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../../db";
import { JarsError, type JarsErrorCode } from "../../domain/errors";
import { goalCycleSkipMarkId } from "../../domain/ids";
import { suggestFeedBps } from "../../jars";
import { createServices } from "../index";

let db: JarsDb;
let seq: number;
let clock: number;
let svc: ReturnType<typeof createServices>;
let nowIso: string;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function setNow(iso: string) {
  nowIso = iso;
  clock = 0;
}

function expectCode(fn: () => unknown, code: JarsErrorCode): JarsError {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(JarsError);
    expect((e as JarsError).code).toBe(code);
    return e as JarsError;
  }
  throw new Error(`Expected JarsError(${code})`);
}

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  setNow("2026-10-10T05:00:00.000Z"); // 2026-10-10 12:00 VN
  svc = createServices(db, {
    origin: "web",
    now: () => new Date(Date.parse(nowIso) + clock++).toISOString(),
    newId: () => uuid(++seq),
  });
});

function setupParentAndCats() {
  const tt = svc.jars.create({
    name: "Tăng trưởng",
    kind: "saving",
    startDate: "2025-09-01",
  });
  const luong = svc.categories.create({ name: "Lương", type: "income" });
  const chi = svc.categories.create({ name: "Bảo hiểm", type: "expense" });
  svc.jars.saveIncomeRule({
    name: "Mặc định",
    categoryIds: [],
    lines: [{ jarId: tt.id, kind: "remainder" }],
    autoApply: true,
  });
  return { tt, luong, chi };
}

describe("Service mục tiêu định kỳ & goalRoom (PRD-08)", () => {
  it("skipGoalCycle chỉ cho mục tiêu lặp, chặn kỳ tương lai và kỳ đã có chi; unskipGoalCycle xoá mềm", () => {
    const { tt, chi } = setupParentAndCats();
    const once = svc.jars.create({
      name: "Laptop",
      kind: "goal",
      parentId: tt.id,
      startDate: "2025-09-01",
      target: 12_000_000,
      deadline: "2026-08-31",
      feedBps: 2000,
    });
    const rec = svc.jars.create({
      name: "Bảo hiểm năm",
      kind: "goal",
      parentId: tt.id,
      startDate: "2025-09-01",
      target: 12_000_000,
      deadline: "2026-08-31",
      feedBps: 2000,
      renewMonths: 12,
    });
    expect(rec.renewMonths).toBe(12);

    // Mục tiêu không lặp → chặn
    expectCode(
      () => svc.jars.skipGoalCycle({ jarId: once.id, cycleIndex: 0 }),
      "VALIDATION",
    );
    // Kỳ tương lai (K = 1 ở 2026-10-10, cycleIndex = 2 > 1) → chặn
    expectCode(
      () => svc.jars.skipGoalCycle({ jarId: rec.id, cycleIndex: 2 }),
      "VALIDATION",
    );

    // Bỏ qua kỳ 0 hợp lệ → ghi mark với cycleStart = mốc hiện tại
    const mark = svc.jars.skipGoalCycle({ jarId: rec.id, cycleIndex: 0 });
    expect(mark.id).toBe(
      goalCycleSkipMarkId(rec.id, "2025-09-01", "2026-08-31"),
    );
    expect(svc.jars.get(rec.id).progress?.cycles?.skippedCycles).toHaveLength(
      1,
    );

    // Huỷ bỏ qua → xoá mềm
    svc.jars.unskipGoalCycle({ jarId: rec.id, cycleIndex: 0 });
    expect(svc.jars.get(rec.id).progress?.cycles?.skippedCycles).toHaveLength(
      0,
    );

    // Kỳ 0 đã có chi → chặn bỏ qua
    const exp = svc.transactions.create({
      occurredAt: "2026-08-15T09:00:00+07:00",
      categoryId: chi.id,
      amount: 4_000_000,
    });
    svc.jars.setTransactionJar(exp.id, rec.id);
    expectCode(
      () => svc.jars.skipGoalCycle({ jarId: rec.id, cycleIndex: 0 }),
      "VALIDATION",
    );
  });

  it("updateJar tính lại mốc cycleStart/deadline theo 3 trường hợp PRD-08 §2.3 và giữ mốc khi chỉ sửa tên", () => {
    const { tt } = setupParentAndCats();
    const rec = svc.jars.create({
      name: "Bảo hiểm năm",
      kind: "goal",
      parentId: tt.id,
      startDate: "2025-09-01",
      target: 12_000_000,
      deadline: "2026-08-31",
      feedBps: 2000,
      renewMonths: 12,
    });

    // 1. Chỉ sửa tên/cách tách → không đổi mốc hay deadline gốc
    const renamed = svc.jars.update(rec.id, {
      name: "BH sức khỏe",
      feedBps: 3000,
    });
    expect(renamed.cycleStart).toBeNull();
    expect(renamed.deadline).toBe("2026-08-31");

    // 2. Sửa hạn mới < hôm nay (2026-10-10) → VALIDATION
    expectCode(
      () => svc.jars.update(rec.id, { deadline: "2026-10-01" }),
      "VALIDATION",
    );

    // 3. Sửa target không sửa hạn → mốc = đầu kỳ K (2026-09-01), deadline = d_K (2027-08-31)
    const updatedTarget = svc.jars.update(rec.id, { target: 14_000_000 });
    expect(updatedTarget.cycleStart).toBe("2026-09-01");
    expect(updatedTarget.deadline).toBe("2027-08-31");

    // 4. Sửa hạn mới hợp lệ → giữ mốc kỳ hiện tại, cập nhật deadline mới
    const updatedDeadline = svc.jars.update(rec.id, { deadline: "2027-09-30" });
    expect(updatedDeadline.cycleStart).toBe("2026-09-01");
    expect(updatedDeadline.deadline).toBe("2027-09-30");
  });

  it("previewAllocation và applyAllocation dùng goalRoom cho kịch bản PRD-08 §2.5 #1, #7, #8, #11", () => {
    const { tt, luong, chi } = setupParentAndCats();

    // Kịch bản #1: chi muộn 12tr cho kỳ 0 sau khi kỳ 1 mở, số dư 1tr → thiếu 11tr
    const g1 = svc.jars.create({
      name: "BH #1",
      kind: "goal",
      parentId: tt.id,
      startDate: "2025-09-01",
      target: 12_000_000,
      deadline: "2026-08-31",
      feedBps: 5000,
      renewMonths: 12,
    });
    svc.jars.seedJars([{ jarId: g1.id, amount: 13_000_000 }]);
    const lateExp = svc.transactions.create({
      occurredAt: "2026-10-05T09:00:00+07:00",
      categoryId: chi.id,
      amount: 12_000_000,
    });
    svc.jars.setTransactionJar(lateExp.id, g1.id);
    const p1 = svc.jars.previewAllocation({
      amount: 30_000_000,
      categoryId: luong.id,
    });
    expect(p1.goalInputs.find((g) => g.jarId === g1.id)?.room).toBe(11_000_000);
    expect(p1.lines.find((l) => l.jarId === g1.id)?.amount).toBe(11_000_000);

    // Kịch bản #7: có 12tr, chi 14tr (hũ -2tr) → thiếu 2tr (tự nạp bù)
    const g7 = svc.jars.create({
      name: "BH #7",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-01-01",
      target: 12_000_000,
      deadline: "2026-12-31",
      feedBps: 2000,
      renewMonths: 12,
    });
    svc.jars.seedJars([{ jarId: g7.id, amount: 12_000_000 }]);
    const overExp = svc.transactions.create({
      occurredAt: "2026-06-01T09:00:00+07:00",
      categoryId: chi.id,
      amount: 14_000_000,
    });
    svc.jars.setTransactionJar(overExp.id, g7.id);
    const p7 = svc.jars.previewAllocation({
      amount: 20_000_000,
      categoryId: luong.id,
    });
    expect(p7.goalInputs.find((g) => g.jarId === g7.id)?.room).toBe(2_000_000);

    // Kịch bản #8: kỳ 0 đã chi đủ 12tr, chi trước 12tr cho năm sau (hũ -12tr) → thiếu 12tr
    const g8 = svc.jars.create({
      name: "BH #8",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-01-01",
      target: 12_000_000,
      deadline: "2026-12-31",
      feedBps: 2000,
      renewMonths: 12,
    });
    svc.jars.seedJars([{ jarId: g8.id, amount: 12_000_000 }]);
    const e8a = svc.transactions.create({
      occurredAt: "2026-05-01T09:00:00+07:00",
      categoryId: chi.id,
      amount: 12_000_000,
    });
    const e8b = svc.transactions.create({
      occurredAt: "2026-09-28T09:00:00+07:00",
      categoryId: chi.id,
      amount: 12_000_000,
    });
    svc.jars.setTransactionJar(e8a.id, g8.id);
    svc.jars.setTransactionJar(e8b.id, g8.id);
    expect(svc.jars.get(g8.id).progress?.cycles?.prepaidCycles).toHaveLength(1);
    const p8 = svc.jars.previewAllocation({
      amount: 20_000_000,
      categoryId: luong.id,
    });
    expect(p8.goalInputs.find((g) => g.jarId === g8.id)?.room).toBe(12_000_000);

    // Kịch bản #11: không lặp, đã dành 12tr, chi 6tr sau hạn → tiến độ 12, thiếu 0, applyAllocation chặn nạp thêm
    const g11 = svc.jars.create({
      name: "Xe #11",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-01-01",
      target: 12_000_000,
      deadline: "2026-08-31",
      feedMonthly: 2_000_000,
    });
    svc.jars.seedJars([{ jarId: g11.id, amount: 12_000_000 }]);
    const e11 = svc.transactions.create({
      occurredAt: "2026-09-15T09:00:00+07:00",
      categoryId: chi.id,
      amount: 6_000_000,
    });
    svc.jars.setTransactionJar(e11.id, g11.id);
    const inc = svc.transactions.create({
      occurredAt: "2026-10-10T09:00:00+07:00",
      categoryId: luong.id,
      amount: 1_000_000,
    });
    expectCode(
      () =>
        svc.jars.applyAllocation(inc.id, [
          { jarId: g11.id, amount: 1_000_000 },
        ]),
      "VALIDATION",
    );
  });

  it("mục tiêu cũ đã chi một phần (PRD-08 §5 #1) và mục tiêu reached cũ trên DB được nạp lại khi kỳ mới mở", () => {
    const { tt, luong, chi } = setupParentAndCats();
    // Mục tiêu cũ không lặp: nạp 8tr, chi 4tr → tiến độ 8tr, thiếu 4tr
    const legacy = svc.jars.create({
      name: "Mục tiêu cũ",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-01-01",
      target: 12_000_000,
      deadline: "2026-12-31",
      feedBps: 5000,
    });
    svc.jars.seedJars([{ jarId: legacy.id, amount: 8_000_000 }]);
    const exp = svc.transactions.create({
      occurredAt: "2026-06-01T09:00:00+07:00",
      categoryId: chi.id,
      amount: 4_000_000,
    });
    svc.jars.setTransactionJar(exp.id, legacy.id);
    expect(svc.jars.get(legacy.id).progress?.cycles?.missing).toBe(4_000_000);

    // Mục tiêu lặp có status = "reached" cũ trong DB → sang kỳ 1 vẫn được nạp bình thường
    const reachedOld = svc.jars.create({
      name: "BH reached cũ",
      kind: "goal",
      parentId: tt.id,
      startDate: "2025-09-01",
      target: 12_000_000,
      deadline: "2026-08-31",
      feedBps: 5000,
      renewMonths: 12,
    });
    svc.jars.seedJars([{ jarId: reachedOld.id, amount: 12_000_000 }]);
    db.update(schema.jars)
      .set({ status: "reached" })
      .where(eq(schema.jars.id, reachedOld.id))
      .run();

    const preview = svc.jars.previewAllocation({
      amount: 10_000_000,
      categoryId: luong.id,
    });
    expect(
      preview.goalInputs.find((g) => g.jarId === reachedOld.id)?.room,
    ).toBe(12_000_000);
    expect(preview.lines.find((l) => l.jarId === reachedOld.id)?.amount).toBe(
      5_000_000,
    );
  });

  it("thứ tự mục tiêu cố định dùng priorityDeadline và suggestFeedBps dùng missing", () => {
    const { tt, luong } = setupParentAndCats();
    // gA: lặp 12 tháng, kỳ 0 quá hạn 2026-08-31 còn thiếu → priorityDeadline = 2026-08-31
    const gA = svc.jars.create({
      name: "G-A quá hạn",
      kind: "goal",
      parentId: tt.id,
      startDate: "2025-09-01",
      target: 5_000_000,
      deadline: "2026-08-31",
      feedMonthly: 2_000_000,
      renewMonths: 12,
    });
    // gB: không lặp, hạn 2026-12-31 → priorityDeadline = 2026-12-31
    const gB = svc.jars.create({
      name: "G-B sắp hạn",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-01-01",
      target: 5_000_000,
      deadline: "2026-12-31",
      feedMonthly: 2_000_000,
    });

    // Thu 2.5tr → gA (priorityDeadline 2026-08-31) lấy đủ 2tr trước, gB lấy 500k
    const preview = svc.jars.previewAllocation({
      amount: 2_500_000,
      categoryId: luong.id,
    });
    expect(preview.lines.find((l) => l.jarId === gA.id)?.amount).toBe(
      2_000_000,
    );
    expect(preview.lines.find((l) => l.jarId === gB.id)?.amount).toBe(500_000);

    // suggestFeedBps dùng missing trực tiếp thay cho target - balance
    expect(
      suggestFeedBps({
        target: 12_000_000,
        missing: 6_000_000,
        today: "2026-10-10",
        deadline: "2027-04-10",
        averageParentFeed: 10_000_000,
      }),
    ).toBe(1000);
  });
});
