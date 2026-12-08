import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../../db";
import { JarsError, type JarsErrorCode } from "../../domain/errors";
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
  setNow("2026-12-10T05:00:00.000Z"); // 2026-12-10 12:00 VN
  svc = createServices(db, {
    origin: "web",
    now: () => new Date(Date.parse(nowIso) + clock++).toISOString(),
    newId: () => uuid(++seq),
  });
});

function setupSpendJar(monthlyLimit: number | null = 4_000_000) {
  const ty = svc.jars.create({
    name: "Thiết yếu",
    kind: "spend",
    startDate: "2026-11-01",
    monthlyLimit,
  });
  const catDaily = svc.categories.create({ name: "Ăn uống", type: "expense" });
  const catBill = svc.categories.create({ name: "Tiền điện", type: "expense" });
  svc.jars.setCategoryJar(catDaily.id, ty.id);
  svc.jars.setCategoryJar(catBill.id, ty.id);
  svc.jars.seedJars([{ jarId: ty.id, amount: 10_000_000 }]);
  return { ty, catDaily, catBill };
}

describe("Giới hạn chi tháng trên hũ chi tiêu (ADR 27)", () => {
  it("chỉ cho phép đặt monthlyLimit trên hũ spend và hỗ trợ sửa/xoá giới hạn", () => {
    const saving = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    expectCode(
      () =>
        svc.jars.create({
          name: "Tích luỹ sai",
          kind: "saving",
          startDate: "2026-11-01",
          monthlyLimit: 1_000_000,
        }),
      "VALIDATION",
    );
    expectCode(
      () =>
        svc.jars.create({
          name: "Mục tiêu sai",
          kind: "goal",
          parentId: saving.id,
          startDate: "2026-11-01",
          target: 5_000_000,
          deadline: "2027-01-31",
          feedMonthly: 500_000,
          monthlyLimit: 1_000_000,
        }),
      "VALIDATION",
    );

    const spend = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
      monthlyLimit: 4_000_000,
    });
    expect(spend.monthlyLimit).toBe(4_000_000);

    const updated = svc.jars.update(spend.id, { monthlyLimit: 5_000_000 });
    expect(updated.monthlyLimit).toBe(5_000_000);

    const cleared = svc.jars.update(spend.id, { monthlyLimit: null });
    expect(cleared.monthlyLimit).toBeNull();
  });

  it("loại trừ khoản cố định chi đúng hạn và tính phần chi vượt vào giới hạn tháng", () => {
    const { ty, catDaily, catBill } = setupSpendJar(4_000_000);
    const bill = svc.jars.createBill({
      jarId: ty.id,
      name: "Tiền điện",
      amount: 500_000,
      dueDay: 10,
      categoryId: catBill.id,
      startMonth: "2026-12",
    });

    // Chi hằng ngày 1.200.000
    svc.transactions.create({
      categoryId: catDaily.id,
      amount: 1_200_000,
      occurredAt: "2026-12-05T12:00:00+07:00",
    });
    // Đóng tiền điện 650.000 (vượt kế hoạch 500.000 là 150.000)
    const txBill = svc.transactions.create({
      categoryId: catBill.id,
      amount: 650_000,
      occurredAt: "2026-12-09T12:00:00+07:00",
    });
    svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-12",
      transactionId: txBill.id,
    });

    const detail = svc.jars.get(ty.id, { month: "2026-12" });
    expect(detail.monthlyLimitStatus).toMatchObject({
      limit: 4_000_000,
      billExcluded: 500_000,
      billOverpay: 150_000,
      spent: 1_350_000,
      remaining: 2_650_000,
      status: "ok",
    });
  });

  it("khoản cố định chi ít hơn kế hoạch không cộng thêm phần dư vào giới hạn tháng", () => {
    const { ty, catBill } = setupSpendJar(4_000_000);
    const bill = svc.jars.createBill({
      jarId: ty.id,
      name: "Tiền điện",
      amount: 500_000,
      dueDay: 10,
      categoryId: catBill.id,
      startMonth: "2026-12",
    });

    const txBill = svc.transactions.create({
      categoryId: catBill.id,
      amount: 350_000,
      occurredAt: "2026-12-09T12:00:00+07:00",
    });
    svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-12",
      transactionId: txBill.id,
    });

    const detail = svc.jars.get(ty.id, { month: "2026-12" });
    expect(detail.monthlyLimitStatus).toMatchObject({
      limit: 4_000_000,
      billExcluded: 350_000,
      billOverpay: 0,
      spent: 0,
      remaining: 4_000_000,
    });
  });

  it("gộp nhiều lần chi cho cùng một khoản cố định trong tháng và xử lý chi muộn cho tháng trước", () => {
    const { ty, catBill } = setupSpendJar(4_000_000);
    const bill = svc.jars.createBill({
      jarId: ty.id,
      name: "Học phí",
      amount: 500_000,
      dueDay: 15,
      categoryId: catBill.id,
      startMonth: "2026-11",
    });

    const tx1 = svc.transactions.create({
      categoryId: catBill.id,
      amount: 300_000,
      occurredAt: "2026-12-03T10:00:00+07:00",
    });
    const tx2 = svc.transactions.create({
      categoryId: catBill.id,
      amount: 350_000,
      occurredAt: "2026-12-08T10:00:00+07:00",
    });
    svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-12",
      transactionId: tx1.id,
    });
    svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-12",
      transactionId: tx2.id,
    });

    // Đóng muộn kỳ 2026-11 trong 2026-12 (500k) vẫn được loại trừ khỏi giới hạn tháng 12
    const txLate = svc.transactions.create({
      categoryId: catBill.id,
      amount: 500_000,
      occurredAt: "2026-12-10T09:00:00+07:00",
    });
    svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-11",
      transactionId: txLate.id,
    });

    const detail = svc.jars.get(ty.id, { month: "2026-12" });
    expect(detail.monthlyLimitStatus).toMatchObject({
      billExcluded: 1_000_000,
      billOverpay: 150_000,
      spent: 150_000,
      remaining: 3_850_000,
    });
  });

  it("chi được override sang hũ mục tiêu không bị trừ nhầm vào giới hạn hũ chi tiêu và overview chỉ cộng hũ có giới hạn", () => {
    const { ty, catDaily } = setupSpendJar(3_000_000);
    svc.jars.create({
      name: "Dự phòng",
      kind: "spend",
      startDate: "2026-11-01",
      monthlyLimit: null,
    });
    const goal = svc.jars.create({
      name: "Du lịch",
      kind: "goal",
      parentId: ty.id,
      startDate: "2026-11-01",
      target: 5_000_000,
      deadline: "2027-06-30",
      feedMonthly: 500_000,
    });

    svc.transactions.create({
      categoryId: catDaily.id,
      amount: 600_000,
      occurredAt: "2026-12-04T12:00:00+07:00",
    });
    const txToGoal = svc.transactions.create({
      categoryId: catDaily.id,
      amount: 900_000,
      occurredAt: "2026-12-05T12:00:00+07:00",
    });
    svc.jars.setTransactionJar(txToGoal.id, goal.id);

    const overview = svc.jars.list({ month: "2026-12" });
    expect(overview.monthlyLimitSummary).toEqual({
      month: "2026-12",
      jarCount: 1,
      totalLimit: 3_000_000,
      totalSpent: 600_000,
      totalRemaining: 2_400_000,
      pct: 20,
      status: "ok",
    });
  });
});
