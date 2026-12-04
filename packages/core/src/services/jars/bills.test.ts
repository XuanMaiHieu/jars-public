import * as schema from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../../db";
import { JarsError, type JarsErrorCode } from "../../domain/errors";
import { jarBillPaidMarkId, jarBillSkipMarkId } from "../../domain/ids";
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

function setupSpendJar() {
  const ty = svc.jars.create({
    name: "Thiết yếu",
    kind: "spend",
    startDate: "2026-11-01",
  });
  const cat = svc.categories.create({
    name: "Dịch vụ online",
    type: "expense",
  });
  svc.jars.setCategoryJar(cat.id, ty.id);
  svc.jars.seedJars([{ jarId: ty.id, amount: 6_000_000 }]);
  return { ty, cat };
}

describe("Service khoản cố định (PRD-07)", () => {
  it("chỉ cho tạo khoản cố định trên hũ chi tiêu còn sống", () => {
    const saving = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const goal = svc.jars.create({
      name: "Bảo hiểm",
      kind: "goal",
      parentId: saving.id,
      startDate: "2026-11-01",
      target: 12_000_000,
      deadline: "2027-08-31",
      feedMonthly: 1_000_000,
    });

    expectCode(
      () =>
        svc.jars.createBill({
          jarId: saving.id,
          name: "Internet",
          amount: 200_000,
          dueDay: 15,
          startMonth: "2026-12",
        }),
      "VALIDATION",
    );
    expectCode(
      () =>
        svc.jars.createBill({
          jarId: goal.id,
          name: "Internet",
          amount: 200_000,
          dueDay: 15,
          startMonth: "2026-12",
        }),
      "VALIDATION",
    );
  });

  it("tạo, liệt kê, sửa và xoá mềm khoản cố định với updated_at do core set", () => {
    const { ty, cat } = setupSpendJar();
    const bill = svc.jars.createBill({
      jarId: ty.id,
      name: "Tiền nhà",
      amount: 3_000_000,
      dueDay: 5,
      categoryId: cat.id,
      startMonth: "2026-11",
    });
    expect(bill.updatedAt).toBeTruthy();
    expect(svc.jars.listBills(ty.id)).toHaveLength(1);
    expect(svc.jars.listBills()).toHaveLength(1);

    const updated = svc.jars.updateBill(bill.id, {
      amount: 3_200_000,
      endMonth: "2027-12",
    });
    expect(updated.amount).toBe(3_200_000);
    expect(updated.endMonth).toBe("2027-12");
    expect(updated.updatedAt > bill.updatedAt).toBe(true);

    expectCode(
      () => svc.jars.updateBill(bill.id, { endMonth: "2026-10" }),
      "VALIDATION",
    );

    svc.jars.deleteBill(bill.id);
    expect(svc.jars.listBills(ty.id)).toHaveLength(0);
    const raw = db
      .select()
      .from(schema.jarBills)
      .where(eq(schema.jarBills.id, bill.id))
      .get();
    expect(raw?.deletedAt).not.toBeNull();
  });

  it("markBillPaid kiểm tra loại chi, hũ hiệu lực, tháng hợp lệ và xoá mềm skip cùng tháng", () => {
    const { ty, cat } = setupSpendJar();
    const otherSpend = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const otherCat = svc.categories.create({ name: "Cafe", type: "expense" });
    svc.jars.setCategoryJar(otherCat.id, otherSpend.id);
    const incomeCat = svc.categories.create({ name: "Lương", type: "income" });

    const bill = svc.jars.createBill({
      jarId: ty.id,
      name: "Tiền nhà",
      amount: 3_000_000,
      dueDay: 5,
      categoryId: cat.id,
      startMonth: "2026-11",
    });

    const incTx = svc.transactions.create({
      occurredAt: "2026-12-02T09:00:00+07:00",
      categoryId: incomeCat.id,
      amount: 10_000_000,
    });
    const otherJarTx = svc.transactions.create({
      occurredAt: "2026-12-02T09:00:00+07:00",
      categoryId: otherCat.id,
      amount: 3_000_000,
    });
    const okTx = svc.transactions.create({
      occurredAt: "2026-12-02T09:00:00+07:00",
      categoryId: cat.id,
      amount: 3_000_000,
    });

    // Chặn giao dịch thu, chặn khác hũ, chặn tháng sai (không phải tháng tx hoặc tháng trước)
    expectCode(
      () =>
        svc.jars.markBillPaid({
          billId: bill.id,
          month: "2026-12",
          transactionId: incTx.id,
        }),
      "VALIDATION",
    );
    expectCode(
      () =>
        svc.jars.markBillPaid({
          billId: bill.id,
          month: "2026-12",
          transactionId: otherJarTx.id,
        }),
      "VALIDATION",
    );
    expectCode(
      () =>
        svc.jars.markBillPaid({
          billId: bill.id,
          month: "2026-10",
          transactionId: okTx.id,
        }),
      "VALIDATION",
    );

    // Skip tháng 11 trước, rồi markBillPaid tháng 11 (đánh dấu muộn từ giao dịch 02/12) → tự xoá mềm skip
    const skipMark = svc.jars.skipBill({ billId: bill.id, month: "2026-11" });
    expect(skipMark.id).toBe(jarBillSkipMarkId(bill.id, "2026-11"));

    const paidMark = svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-11",
      transactionId: okTx.id,
    });
    expect(paidMark.id).toBe(jarBillPaidMarkId(okTx.id));
    const skipRow = db
      .select()
      .from(schema.jarBillMarks)
      .where(eq(schema.jarBillMarks.id, skipMark.id))
      .get();
    expect(skipRow?.deletedAt).not.toBeNull();
  });

  it("markBillPaid báo CONFLICT kèm tên khoản đang gắn khi giao dịch đã gắn khoản khác, force=true cho chuyển", () => {
    const { ty, cat } = setupSpendJar();
    const b1 = svc.jars.createBill({
      jarId: ty.id,
      name: "Google One",
      amount: 150_000,
      dueDay: 5,
      categoryId: cat.id,
      startMonth: "2026-12",
    });
    const b2 = svc.jars.createBill({
      jarId: ty.id,
      name: "App chi tiêu",
      amount: 68_000,
      dueDay: 10,
      categoryId: cat.id,
      startMonth: "2026-12",
    });
    const tx = svc.transactions.create({
      occurredAt: "2026-12-05T10:00:00+07:00",
      categoryId: cat.id,
      amount: 150_000,
    });

    svc.jars.markBillPaid({
      billId: b1.id,
      month: "2026-12",
      transactionId: tx.id,
    });

    const err = expectCode(
      () =>
        svc.jars.markBillPaid({
          billId: b2.id,
          month: "2026-12",
          transactionId: tx.id,
        }),
      "CONFLICT",
    );
    expect(err.message).toContain("Google One");

    const moved = svc.jars.markBillPaid({
      billId: b2.id,
      month: "2026-12",
      transactionId: tx.id,
      force: true,
    });
    expect(moved.billId).toBe(b2.id);

    const liveMarks = db
      .select()
      .from(schema.jarBillMarks)
      .where(isNull(schema.jarBillMarks.deletedAt))
      .all();
    expect(liveMarks).toHaveLength(1);
    expect(liveMarks[0]?.id).toBe(jarBillPaidMarkId(tx.id));
    expect(liveMarks[0]?.billId).toBe(b2.id);

    const jarView = svc.jars.get(ty.id);
    const b1View = jarView.bills?.items.find(
      (item) => item.bill.id === b1.id && item.month === "2026-12",
    );
    const b2View = jarView.bills?.items.find(
      (item) => item.bill.id === b2.id && item.month === "2026-12",
    );
    expect(b1View?.paidAmount).toBe(0);
    expect(b1View?.paidCount).toBe(0);
    expect(b1View?.status.kind).toBe("overdue");
    expect(b2View?.paidAmount).toBe(150_000);
    expect(b2View?.paidCount).toBe(1);
    expect(b2View?.remaining).toBe(0);
    expect(b2View?.status.kind).toBe("overpaid");
  });

  it("skipBill chặn khi đã có paid hợp lệ; unmarkBill xoá mềm mark", () => {
    const { ty, cat } = setupSpendJar();
    const bill = svc.jars.createBill({
      jarId: ty.id,
      name: "Google One",
      amount: 150_000,
      dueDay: 5,
      categoryId: cat.id,
      startMonth: "2026-12",
    });
    const tx = svc.transactions.create({
      occurredAt: "2026-12-05T10:00:00+07:00",
      categoryId: cat.id,
      amount: 150_000,
    });
    const paid = svc.jars.markBillPaid({
      billId: bill.id,
      month: "2026-12",
      transactionId: tx.id,
    });

    expectCode(
      () => svc.jars.skipBill({ billId: bill.id, month: "2026-12" }),
      "VALIDATION",
    );

    svc.jars.unmarkBill(paid.id);
    const skipped = svc.jars.skipBill({ billId: bill.id, month: "2026-12" });
    expect(skipped.kind).toBe("skip");
  });

  it("billCandidates, suggestBillForTransaction và listJars/getJar trả đúng bills (tháng này + tháng trước chưa đánh dấu)", () => {
    const { ty, cat } = setupSpendJar();
    const b1 = svc.jars.createBill({
      jarId: ty.id,
      name: "Tiền nhà",
      amount: 3_000_000,
      dueDay: 5,
      categoryId: cat.id,
      startMonth: "2026-11",
    });
    const b2 = svc.jars.createBill({
      jarId: ty.id,
      name: "Google One",
      amount: 150_000,
      dueDay: 15,
      categoryId: cat.id,
      startMonth: "2026-12",
    });

    const txClose = svc.transactions.create({
      occurredAt: "2026-12-04T09:00:00+07:00",
      categoryId: cat.id,
      amount: 155_000,
      note: "Google",
    });

    // Gợi ý sau khi lưu chi: chọn khoản chênh nhỏ nhất (Google One)
    const sug = svc.jars.suggestBillForTransaction(txClose.id);
    expect(sug?.primary.id).toBe(b2.id);
    expect(sug?.others.map((b) => b.id)).toEqual([b1.id]);

    // Ứng viên cho b2 tháng 12
    const cands = svc.jars.billCandidates(b2.id, "2026-12");
    expect(cands).toHaveLength(1);
    expect(cands[0]?.transactionId).toBe(txClose.id);
    expect(cands[0]?.sameCategory).toBe(true);

    // listJars: reserved chỉ tính tháng hiện tại (3tr + 150k = 3.15tr), items gồm cả b1 tháng 11 chưa đánh dấu
    const overview = svc.jars.list();
    const tyView = overview.jars.find((j) => j.id === ty.id);
    expect(tyView?.bills?.reserved).toBe(3_150_000);
    expect(tyView?.bills?.available).toBe(6_000_000 - 155_000 - 3_150_000);
    expect(tyView?.bills?.items.filter((i) => !i.isPreviousMonth)).toHaveLength(
      2,
    );
    expect(tyView?.bills?.items.filter((i) => i.isPreviousMonth)).toHaveLength(
      1,
    );
    expect(tyView?.bills?.items.find((i) => i.isPreviousMonth)?.month).toBe(
      "2026-11",
    );
  });
});
