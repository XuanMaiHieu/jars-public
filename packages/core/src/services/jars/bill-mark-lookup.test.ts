import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../../db";
import { JarsError } from "../../domain/errors";
import { createServices } from "../index";

let db: JarsDb;
let seq: number;
let clock: number;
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
  clock = 0;
  const base = Date.parse("2026-12-10T05:00:00.000Z");
  svc = createServices(db, {
    origin: "web",
    now: () => new Date(base + clock++).toISOString(),
    newId: () => uuid(++seq),
  });
});

function setupBillAndTx(occurredAt = "2026-12-05T10:00:00+07:00") {
  const ty = svc.jars.create({
    name: "Thiết yếu",
    kind: "spend",
    startDate: "2026-09-01",
  });
  const cat = svc.categories.create({ name: "Ck cho chị", type: "expense" });
  svc.jars.setCategoryJar(cat.id, ty.id);
  const bill = svc.jars.createBill({
    jarId: ty.id,
    name: "Tiền nhà",
    amount: 3_000_000,
    dueDay: 5,
    categoryId: cat.id,
    startMonth: "2026-09",
  });
  const tx = svc.transactions.create({
    amount: 3_000_000,
    categoryId: cat.id,
    occurredAt,
  });
  return { bill, tx };
}

describe("getTransactionBillMark", () => {
  it("trả null khi giao dịch chưa được đánh dấu khoản cố định", () => {
    const { tx } = setupBillAndTx();
    expect(svc.jars.getTransactionBillMark(tx.id)).toBeNull();
  });

  it("trả đúng mark đang gắn kể cả với giao dịch ở tháng cũ", () => {
    const { bill, tx } = setupBillAndTx("2026-10-05T10:00:00+07:00");
    const mark = svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-10",
      transactionId: tx.id,
    });
    expect(svc.jars.getTransactionBillMark(tx.id)).toEqual(mark);
  });

  it("trả null sau khi bỏ đánh dấu (xoá mềm)", () => {
    const { bill, tx } = setupBillAndTx();
    const mark = svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-12",
      transactionId: tx.id,
    });
    svc.jars.unmarkBill(mark.id);
    expect(svc.jars.getTransactionBillMark(tx.id)).toBeNull();
  });

  it("trả null khi khoản cố định bị xoá mềm", () => {
    const { bill, tx } = setupBillAndTx();
    svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-12",
      transactionId: tx.id,
    });
    svc.jars.deleteBill(bill.id);
    expect(svc.jars.getTransactionBillMark(tx.id)).toBeNull();
  });

  it("báo lỗi VALIDATION khi txId không phải UUID hợp lệ", () => {
    expect(() => svc.jars.getTransactionBillMark("not-a-uuid")).toThrow(
      JarsError,
    );
  });
});
