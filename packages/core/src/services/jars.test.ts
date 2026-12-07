import * as schema from "@jars/db";
import { jarEntries, jarOverrides, transactions } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { JarsError, type JarsErrorCode } from "../domain/errors";
import {
  jarAllocationEntryId,
  jarCategoryId,
  jarOverrideId,
} from "../domain/ids";
import { createServices } from "./index";

let db: JarsDb;
let seq: number;
let clock: number;
let svc: ReturnType<typeof createServices>;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** "Now" = 18/11/2026 12:00 VN, +1 ms per call. */
const nowFn = () =>
  new Date(Date.UTC(2026, 10, 18, 5, 0, 0, clock++)).toISOString();

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  clock = 0;
  svc = createServices(db, {
    origin: "web",
    now: nowFn,
    newId: () => uuid(++seq),
  });
});

describe("Jars service: quota mục tiêu cố định", () => {
  it("chia lại cùng khoản thu giữ nguyên quota và entry", () => {
    const luong = cat("Lương", "income");
    const me = svc.jars.create({
      name: "Hũ mẹ",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const goal = svc.jars.create({
      name: "Bảo hiểm",
      kind: "goal",
      parentId: me.id,
      startDate: "2026-11-01",
      target: 8_000_000,
      deadline: "2027-12-01",
      feedMonthly: 1_000_000,
    });
    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [{ jarId: me.id, kind: "remainder" }],
    });
    const income = tx(luong.id, "2026-11-05T09:00:00+07:00", 600_000);
    const first = svc.jars.previewAllocation({ txId: income.id });
    expect(first.lines).toContainEqual({ jarId: goal.id, amount: 600_000 });
    svc.jars.applyAllocation(income.id, first.lines);
    const again = svc.jars.previewAllocation({ txId: income.id });
    expect(again.lines).toEqual(first.lines);
    svc.jars.applyAllocation(income.id, again.lines);
    expect(
      db
        .select()
        .from(jarEntries)
        .where(eq(jarEntries.sourceTxId, income.id))
        .all(),
    ).toHaveLength(1);
  });

  it("chia ngược thứ tự trong tháng không vượt quota: khoản ngày 20 lấy trước, khoản ngày 3 vào goal 0 và phần dư ở lại hũ cha", () => {
    const luong = cat("Lương", "income");
    const me = svc.jars.create({
      name: "Hũ mẹ",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const goal = svc.jars.create({
      name: "Bảo hiểm",
      kind: "goal",
      parentId: me.id,
      startDate: "2026-11-01",
      target: 8_000_000,
      deadline: "2027-12-01",
      feedMonthly: 600_000,
    });
    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [{ jarId: me.id, kind: "remainder" }],
    });
    const early = tx(luong.id, "2026-11-03T09:00:00+07:00", 600_000);
    const late = tx(luong.id, "2026-11-20T09:00:00+07:00", 600_000);

    const latePreview = svc.jars.previewAllocation({ txId: late.id });
    expect(latePreview.lines).toContainEqual({
      jarId: goal.id,
      amount: 600_000,
    });
    svc.jars.applyAllocation(late.id, latePreview.lines);

    const earlyPreview = svc.jars.previewAllocation({ txId: early.id });
    expect(earlyPreview.lines).toEqual([
      { jarId: me.id, amount: 600_000 },
      { jarId: goal.id, amount: 0 },
    ]);
    svc.jars.applyAllocation(early.id, earlyPreview.lines);

    const goalEntries = db
      .select()
      .from(jarEntries)
      .where(eq(jarEntries.jarId, goal.id))
      .all();
    expect(goalEntries.reduce((sum, e) => sum + e.amount, 0)).toBe(600_000);

    const parentEntries = db
      .select()
      .from(jarEntries)
      .where(eq(jarEntries.jarId, me.id))
      .all();
    expect(parentEntries.reduce((sum, e) => sum + e.amount, 0)).toBe(600_000);
  });

  it("previewAllocation trả về goalInputs đã trừ phần của chính khoản thu và tính theo tháng VN của khoản thu", () => {
    const luong = cat("Lương", "income");
    const me = svc.jars.create({
      name: "Hũ mẹ",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const goal = svc.jars.create({
      name: "Bảo hiểm",
      kind: "goal",
      parentId: me.id,
      startDate: "2026-11-01",
      target: 8_000_000,
      deadline: "2027-12-01",
      feedMonthly: 1_000_000,
    });
    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [{ jarId: me.id, kind: "remainder" }],
    });

    const txNov1 = tx(luong.id, "2026-11-05T09:00:00+07:00", 600_000);
    const p1 = svc.jars.previewAllocation({ txId: txNov1.id });
    svc.jars.applyAllocation(txNov1.id, p1.lines);

    // Chia lại chính khoản txNov1: goalInputs phải trừ phần 600k của chính nó
    const resplit = svc.jars.previewAllocation({ txId: txNov1.id });
    expect(resplit.goalInputs).toEqual([
      expect.objectContaining({
        jarId: goal.id,
        parentId: me.id,
        feedMonthly: 1_000_000,
        monthReceived: 0,
        balance: 0,
      }),
    ]);

    // Khoản thu tháng 11 thứ hai, nhưng preview khi đồng hồ đang ở tháng 12
    const txNov2 = tx(luong.id, "2026-11-20T09:00:00+07:00", 800_000);
    let decClock = 0;
    const decSvc = createServices(db, {
      origin: "web",
      now: () =>
        new Date(Date.UTC(2026, 11, 5, 5, 0, 0, decClock++)).toISOString(),
      newId: () => uuid(++seq),
    });
    const pNovInDec = decSvc.jars.previewAllocation({ txId: txNov2.id });
    expect(pNovInDec.goalInputs).toEqual([
      expect.objectContaining({
        jarId: goal.id,
        monthReceived: 600_000,
        balance: 600_000,
      }),
    ]);
    expect(pNovInDec.lines).toEqual([
      { jarId: me.id, amount: 400_000 },
      { jarId: goal.id, amount: 400_000 },
    ]);
  });
});

function expectCode(fn: () => unknown, code: JarsErrorCode, msg?: string) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(JarsError);
    expect((e as JarsError).code).toBe(code);
    if (msg !== undefined) expect((e as JarsError).message).toContain(msg);
    return;
  }
  throw new Error(`expected JarsError ${code}, nothing thrown`);
}

const cat = (name: string, type: "expense" | "income" = "expense") =>
  svc.categories.create({ name, type });

const tx = (categoryId: string, occurredAt: string, amount: number) =>
  svc.transactions.create({ occurredAt, categoryId, amount });

describe("Jars service: số dư, Chưa chia, override, đổi danh mục, loanNet", () => {
  it("bảo toàn bất biến Σ hũ + Chưa chia = Số dư qua seed, allocate, chi, override, transfer, loanNet", () => {
    const luong = cat("Lương IT", "income");
    const an = cat("Ăn uống", "expense");
    const cafe = cat("Cafe", "expense");
    const rac = cat("Chưa xếp", "expense");

    // Chốt số dư đầu tháng 11 = 100.000.000
    svc.checkpoints.create({
      at: "2026-11-01T00:00:00+07:00",
      amount: 100_000_000,
    });

    const thietYeu = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-05",
    });
    const huongThu = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-11-05",
    });
    const tangTruong = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-05",
    });

    svc.jars.setCategoryJar(an.id, thietYeu.id);
    svc.jars.setCategoryJar(cafe.id, huongThu.id);

    // Kiểm tra id tất định của jar_categories
    const jcRow = db
      .select()
      .from(schema.jarCategories)
      .where(eq(schema.jarCategories.categoryId, an.id))
      .get();
    expect(jcRow?.id).toBe(jarCategoryId(an.id));

    // Seed ban đầu: 10tr Thiết yếu, 5tr Hưởng thụ, 70tr Tăng trưởng (tổng 85tr, còn 15tr Chưa chia)
    svc.jars.seedJars([
      { jarId: thietYeu.id, amount: 10_000_000 },
      { jarId: huongThu.id, amount: 5_000_000 },
      { jarId: tangTruong.id, amount: 70_000_000 },
    ]);

    // Chi trước startDate (04/11) không trừ vào hũ
    tx(an.id, "2026-11-04T12:00:00+07:00", 500_000);
    // Chi từ startDate (06/11) trừ vào Thiết yếu
    const anTx = tx(an.id, "2026-11-06T12:00:00+07:00", 1_200_000);
    // Chi chưa xếp hũ (rac) trừ vào Chưa chia
    tx(rac.id, "2026-11-07T12:00:00+07:00", 300_000);
    // Chi Cafe nhưng override sang Thiết yếu
    const cafeTx = tx(cafe.id, "2026-11-08T12:00:00+07:00", 200_000);
    svc.jars.setTransactionJar(cafeTx.id, thietYeu.id);

    const ovRow = db
      .select()
      .from(schema.jarOverrides)
      .where(eq(schema.jarOverrides.transactionId, cafeTx.id))
      .get();
    expect(ovRow?.id).toBe(jarOverrideId(cafeTx.id));

    // Mượn nợ: 1 khoản TRƯỚC start_date (-2tr) không tính vào Tăng trưởng; 1 khoản SAU start_date (-5tr) tính vào Tăng trưởng
    svc.loans.create({
      direction: "lend",
      person: "Bạn cũ",
      amount: 2_000_000,
      occurredAt: "2026-11-02T10:00:00+07:00",
    });
    svc.loans.create({
      direction: "lend",
      person: "Bạn mới",
      amount: 5_000_000,
      occurredAt: "2026-11-10T10:00:00+07:00",
    });

    // Khoản thu 13.083.000 sau startDate chưa chia
    const luongTx = tx(luong.id, "2026-11-11T09:00:00+07:00", 13_083_000);
    svc.jars.saveIncomeRule({
      name: "Lương IT",
      categoryIds: [luong.id],
      lines: [
        { jarId: thietYeu.id, kind: "fixed", value: 4_500_000 },
        { jarId: huongThu.id, kind: "fixed", value: 1_400_000 },
        { jarId: tangTruong.id, kind: "remainder" },
      ],
    });
    expect(svc.jars.listUnallocatedIncome()).toHaveLength(1);

    const preview = svc.jars.previewAllocation({ txId: luongTx.id });
    expect(preview.lines).toEqual([
      { jarId: thietYeu.id, amount: 4_500_000 },
      { jarId: huongThu.id, amount: 1_400_000 },
      { jarId: tangTruong.id, amount: 7_183_000 },
    ]);
    svc.jars.applyAllocation(luongTx.id, preview.lines);
    expect(svc.jars.listUnallocatedIncome()).toHaveLength(0);

    // Chuyển 1.000.000 từ Tăng trưởng sang Hưởng thụ
    const tr = svc.jars.transferBetweenJars({
      fromJarId: tangTruong.id,
      toJarId: huongThu.id,
      amount: 1_000_000,
      note: "Đi chơi",
    });
    expect(tr.entries).toHaveLength(2);
    expect(tr.entries[0]?.transferGroup).toBe(tr.transferGroup);
    expect(tr.entries[1]?.transferGroup).toBe(tr.transferGroup);

    const ov = svc.jars.list({ month: "2026-11" });
    // Số dư thật = 100tr - 500k - 1.2tr - 300k - 200k - 2tr - 5tr + 13.083tr = 103.883.000
    expect(ov.balance).toBe(103_883_000);

    const tyView = ov.jars.find((j) => j.id === thietYeu.id);
    const htView = ov.jars.find((j) => j.id === huongThu.id);
    const ttView = ov.jars.find((j) => j.id === tangTruong.id);

    // Thiết yếu: seed 10tr + alloc 4.5tr - chi 1.2tr - override 200k = 13.100.000
    expect(tyView?.balance).toBe(13_100_000);
    // Hưởng thụ: seed 5tr + alloc 1.4tr + transfer 1tr = 7.400.000
    expect(htView?.balance).toBe(7_400_000);
    // Tăng trưởng: seed 70tr + alloc 7.183tr - transfer 1tr + loanNet(-5tr) = 71.183.000
    expect(ttView?.balance).toBe(71_183_000);
    expect(ttView?.loanNet).toBe(-5_000_000);

    // Bất biến: Σ hũ + Chưa chia = Số dư
    const sumJars =
      (tyView?.balance ?? 0) + (htView?.balance ?? 0) + (ttView?.balance ?? 0);
    expect(sumJars + (ov.unallocated ?? 0)).toBe(ov.balance);
    expect(ov.uncategorizedSpend).toEqual({
      amount: 300_000,
      count: 1,
      categories: [{ categoryId: rac.id, amount: 300_000 }],
    });

    // Đổi hũ danh mục `an` từ Thiết yếu sang Hưởng thụ → chi cũ từ startDate (1.2tr) chuyển sang Hưởng thụ
    svc.jars.setCategoryJar(an.id, huongThu.id);
    const ov2 = svc.jars.list({ month: "2026-11" });
    expect(ov2.jars.find((j) => j.id === thietYeu.id)?.balance).toBe(
      14_300_000,
    );
    expect(ov2.jars.find((j) => j.id === huongThu.id)?.balance).toBe(6_200_000);

    // Chi tiết hũ Thiết yếu có override cafeTx
    const detail = svc.jars.get(thietYeu.id, { month: "2026-11" });
    expect(
      detail.transactions.some((t) => t.id === cafeTx.id && t.overridden),
    ).toBe(true);
    expect(detail.transactions.some((t) => t.id === anTx.id)).toBe(false);
    expect(detail.history).toHaveLength(12);
    expect(detail.history[11]).toEqual({
      month: "2026-11",
      balance: 14_300_000,
    });

    // Xoá mềm override đưa cafeTx về lại Hưởng thụ
    svc.jars.setTransactionJar(cafeTx.id, null);
    const ov3 = svc.jars.list({ month: "2026-11" });
    expect(ov3.jars.find((j) => j.id === thietYeu.id)?.balance).toBe(
      14_500_000,
    );
    expect(ov3.jars.find((j) => j.id === huongThu.id)?.balance).toBe(6_000_000);
  });

  it("không có hũ saving sống thì loanNet rơi vào Chưa chia", () => {
    svc.checkpoints.create({
      at: "2026-11-01T00:00:00+07:00",
      amount: 10_000_000,
    });
    const ty = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    svc.jars.seedJars([{ jarId: ty.id, amount: 4_000_000 }]);
    svc.loans.create({
      direction: "lend",
      person: "An",
      amount: 3_000_000,
      occurredAt: "2026-11-05T10:00:00+07:00",
    });

    const ov = svc.jars.list({ month: "2026-11" });
    expect(ov.balance).toBe(7_000_000);
    expect(ov.jars[0]?.balance).toBe(4_000_000);
    expect(ov.jars[0]?.loanNet).toBe(0);
    expect(ov.unallocated).toBe(3_000_000);
  });

  it("seedJars chỉ cộng vào balance, không cộng vào monthIn; allocate và transfer vào mới cộng monthIn", () => {
    const luong = cat("Lương", "income");
    const dp = svc.jars.create({
      name: "Dự phòng",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });

    svc.jars.seedJars([
      { jarId: dp.id, amount: 40_000_000 },
      { jarId: tt.id, amount: 89_948_257 },
    ]);

    const ovAfterSeed = svc.jars.list({ month: "2026-11" });
    const dpSeedView = ovAfterSeed.jars.find((j) => j.id === dp.id);
    const ttSeedView = ovAfterSeed.jars.find((j) => j.id === tt.id);
    expect(dpSeedView?.balance).toBe(40_000_000);
    expect(dpSeedView?.monthIn).toBe(0);
    expect(ttSeedView?.balance).toBe(89_948_257);
    expect(ttSeedView?.monthIn).toBe(0);

    const dpSeedDetail = svc.jars.get(dp.id, { month: "2026-11" });
    expect(dpSeedDetail.monthIn).toBe(0);
    expect(dpSeedDetail.balance).toBe(40_000_000);
    expect(dpSeedDetail.entries.some((e) => e.kind === "seed")).toBe(true);

    const inc = tx(luong.id, "2026-11-10T09:00:00+07:00", 1_500_000);
    svc.jars.applyAllocation(inc.id, [
      { jarId: dp.id, amount: 500_000 },
      { jarId: tt.id, amount: 1_000_000 },
    ]);
    svc.jars.transferBetweenJars({
      fromJarId: tt.id,
      toJarId: dp.id,
      amount: 200_000,
    });

    const dpAfterIn = svc.jars.get(dp.id, { month: "2026-11" });
    expect(dpAfterIn.balance).toBe(40_700_000);
    expect(dpAfterIn.monthIn).toBe(700_000);
  });
});

describe("Mục tiêu, chia thu nhập, xoá/khôi phục thu, đóng/xoá hũ", () => {
  it("bước 4 mục tiêu: monthIn hũ mẹ gộp phần chuyển sang mục tiêu; đạt target tự chuyển reached; đóng hũ transfer về mẹ hoặc release", () => {
    const luong = cat("Lương", "income");
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const dongHo = svc.jars.create({
      name: "Đồng hồ mới",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-11-01",
      target: 2_000_000,
      deadline: "2027-06-01",
      feedBps: 5000, // 50%
    });

    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [
        { jarId: ht.id, kind: "fixed", value: 3_000_000 },
        { jarId: tt.id, kind: "remainder" },
      ],
    });

    // Lần 1: thu 5tr → ht nhận 3tr nhưng tách 50% (1.5tr) sang Đồng hồ
    const tx1 = tx(luong.id, "2026-11-05T09:00:00+07:00", 5_000_000);
    const p1 = svc.jars.previewAllocation({ txId: tx1.id });
    expect(p1.lines).toEqual([
      { jarId: ht.id, amount: 1_500_000 },
      { jarId: tt.id, amount: 2_000_000 },
      { jarId: dongHo.id, amount: 1_500_000 },
    ]);
    svc.jars.applyAllocation(tx1.id, p1.lines);

    // monthIn của Hưởng thụ gộp cả 1.5tr của Đồng hồ = 3.000.000
    const ov1 = svc.jars.list({ month: "2026-11" });
    const ht1 = ov1.jars.find((j) => j.id === ht.id);
    expect(ht1?.monthIn).toBe(3_000_000);
    expect(ht1?.children).toHaveLength(1);
    expect(ht1?.children[0]?.balance).toBe(1_500_000);
    expect(ht1?.children[0]?.status).toBe("active");

    // Lần 2: thu 5tr → Đồng hồ chỉ còn thiếu 500k nên nhận đúng 500k, Hưởng thụ giữ 2.5tr, Đồng hồ thành reached
    const tx2 = tx(luong.id, "2026-11-15T09:00:00+07:00", 5_000_000);
    const p2 = svc.jars.previewAllocation({ txId: tx2.id });
    expect(p2.lines).toEqual([
      { jarId: ht.id, amount: 2_500_000 },
      { jarId: tt.id, amount: 2_000_000 },
      { jarId: dongHo.id, amount: 500_000 },
    ]);
    svc.jars.applyAllocation(tx2.id, p2.lines);

    const dongHoAfter = svc.jars.get(dongHo.id);
    expect(dongHoAfter.status).toBe("active");
    expect(dongHoAfter.balance).toBe(2_000_000);
    expect(dongHoAfter.progress?.cycles?.effectiveStatus).toBe(
      "enough-for-cycle",
    );
    expect(dongHoAfter.progress?.cycles?.missing).toBe(0);

    // Lần 3: mục tiêu đã đủ kỳ này (room = 0) → nhận 0, Hưởng thụ giữ đủ 3tr
    const p3 = svc.jars.previewAllocation({
      amount: 5_000_000,
      categoryId: luong.id,
    });
    expect(p3.lines).toEqual([
      { jarId: ht.id, amount: 3_000_000 },
      { jarId: tt.id, amount: 2_000_000 },
      { jarId: dongHo.id, amount: 0 },
    ]);

    // Đóng mục tiêu → transfer 2tr về Hưởng thụ
    const closed = svc.jars.update(dongHo.id, { status: "closed" });
    expect(closed.status).toBe("closed");
    expect(svc.jars.get(dongHo.id).balance).toBe(0);
    expect(svc.jars.get(ht.id).balance).toBe(1_500_000 + 2_500_000 + 2_000_000);
    // Đã đóng không còn nằm trong overview
    expect(
      svc.jars.list({ month: "2026-11" }).jars.find((j) => j.id === ht.id)
        ?.children,
    ).toEqual([]);

    // Đóng mục tiêu mồ côi (mẹ đã bị xoá) → release về Chưa chia
    svc.checkpoints.create({
      at: "2026-11-01T00:00:00+07:00",
      amount: 10_000_000,
    });
    const orphanGoal = svc.jars.create({
      name: "Xe mới",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-11-01",
      target: 5_000_000,
      deadline: "2027-06-01",
      feedBps: 2000,
    });
    svc.jars.seedJars([{ jarId: orphanGoal.id, amount: 1_000_000 }]);
    svc.jars.softDelete(tt.id, { balanceTo: ht.id });
    expect(svc.jars.get(orphanGoal.id).parentId).toBeNull();
    svc.jars.update(orphanGoal.id, { status: "closed" });
    expect(svc.jars.get(orphanGoal.id).balance).toBe(0);
    const releaseEntry = db
      .select()
      .from(jarEntries)
      .where(eq(jarEntries.jarId, orphanGoal.id))
      .all()
      .find((e) => e.kind === "release");
    expect(releaseEntry?.amount).toBe(-1_000_000);
  });

  it("applyAllocation dùng jarAllocationEntryId, chia lại không nhân đôi, xoá/khôi phục Thu kéo theo allocate", () => {
    const luong = cat("Lương", "income");
    const ty = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const inc = tx(luong.id, "2026-11-05T09:00:00+07:00", 10_000_000);

    // Chia lần 1: 4tr / 6tr
    const e1 = svc.jars.applyAllocation(inc.id, [
      { jarId: ty.id, amount: 4_000_000 },
      { jarId: tt.id, amount: 6_000_000 },
    ]);
    expect(e1.map((e) => e.id)).toEqual([
      jarAllocationEntryId(inc.id, ty.id),
      jarAllocationEntryId(inc.id, tt.id),
    ]);

    // Chia lại lần 2: 0 / 10tr → dòng của Thiết yếu bị xoá mềm, dòng Tăng trưởng cập nhật thành 10tr
    svc.jars.applyAllocation(inc.id, [
      { jarId: ty.id, amount: 0 },
      { jarId: tt.id, amount: 10_000_000 },
    ]);
    expect(svc.jars.get(ty.id).balance).toBe(0);
    expect(svc.jars.get(tt.id).balance).toBe(10_000_000);

    // Xoá mềm giao dịch Thu → dòng allocate của Tăng trưởng cũng bị xoá mềm với cùng updated_at
    svc.transactions.softDelete(inc.id);
    const txRow = db
      .select()
      .from(transactions)
      .where(eq(transactions.id, inc.id))
      .get();
    const allocTt = db
      .select()
      .from(jarEntries)
      .where(eq(jarEntries.id, jarAllocationEntryId(inc.id, tt.id)))
      .get();
    const allocTy = db
      .select()
      .from(jarEntries)
      .where(eq(jarEntries.id, jarAllocationEntryId(inc.id, ty.id)))
      .get();

    expect(txRow?.deletedAt).not.toBeNull();
    expect(allocTt?.deletedAt).toBe(txRow?.deletedAt);
    expect(allocTt?.updatedAt).toBe(txRow?.updatedAt);
    // Dòng đã bị xoá ở lần chia lại trước đó giữ nguyên tombstone cũ
    expect(allocTy?.deletedAt).not.toBe(txRow?.deletedAt);
    expect(svc.jars.get(tt.id).balance).toBe(0);

    // Khôi phục giao dịch Thu → chỉ khôi phục dòng Tăng trưởng (10tr), Thiết yếu vẫn 0
    svc.transactions.restore(inc.id);
    expect(svc.jars.get(tt.id).balance).toBe(10_000_000);
    expect(svc.jars.get(ty.id).balance).toBe(0);
  });

  it("deleteJar chuyển danh mục + số dư và restoreJar hoàn tác đúng", () => {
    const food = cat("Ăn uống", "expense");
    const j1 = svc.jars.create({
      name: "Hũ 1",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const j2 = svc.jars.create({
      name: "Hũ 2",
      kind: "spend",
      startDate: "2026-11-01",
    });
    svc.jars.setCategoryJar(food.id, j1.id);
    svc.jars.seedJars([{ jarId: j1.id, amount: 3_000_000 }]);

    // Không truyền categoriesTo khi đang có danh mục → VALIDATION
    expectCode(() => svc.jars.softDelete(j1.id), "VALIDATION");

    svc.jars.softDelete(j1.id, { balanceTo: j2.id, categoriesTo: j2.id });
    expect(svc.jars.get(j2.id).balance).toBe(3_000_000);
    expect(svc.jars.get(j2.id).categoryIds).toEqual([food.id]);

    // Hoàn tác xoá j1
    svc.jars.restore(j1.id);
    expect(svc.jars.get(j1.id).balance).toBe(3_000_000);
    expect(svc.jars.get(j1.id).categoryIds).toEqual([food.id]);
    expect(svc.jars.get(j2.id).balance).toBe(0);
    expect(svc.jars.get(j2.id).categoryIds).toEqual([]);
  });

  it("deleteJar có chi cũ không trừ 2 lần (categoriesTo = balanceTo, categoriesTo != balanceTo, số dư âm) và restoreJar đảo ngược đúng", () => {
    const an = cat("Ăn uống", "expense");
    svc.checkpoints.create({
      at: "2026-11-01T00:00:00+07:00",
      amount: 20_000_000,
    });
    const a = svc.jars.create({
      name: "Hũ A",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const b = svc.jars.create({
      name: "Hũ B",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const c = svc.jars.create({
      name: "Hũ C",
      kind: "spend",
      startDate: "2026-11-01",
    });
    svc.jars.setCategoryJar(an.id, a.id);
    svc.jars.seedJars([
      { jarId: a.id, amount: 7_000_000 },
      { jarId: b.id, amount: 1_000_000 },
      { jarId: c.id, amount: 2_000_000 },
    ]);
    // A còn 2tr sau 5tr chi Ăn uống
    tx(an.id, "2026-11-05T12:00:00+07:00", 5_000_000);
    expect(svc.jars.get(a.id).balance).toBe(2_000_000);

    // TH1: categoriesTo = B, balanceTo = B → B tăng đúng +2tr (từ 1tr -> 3tr), bất biến giữ nguyên
    svc.jars.softDelete(a.id, { categoriesTo: b.id, balanceTo: b.id });
    const ov1 = svc.jars.list({ month: "2026-11" });
    expect(ov1.jars.find((j) => j.id === b.id)?.balance).toBe(3_000_000);
    expect(ov1.jars.find((j) => j.id === c.id)?.balance).toBe(2_000_000);
    expect(
      ov1.jars.reduce((s, j) => s + j.balance, 0) + (ov1.unallocated ?? 0),
    ).toBe(ov1.balance);

    // Khôi phục A → A về 2tr, B về 1tr
    svc.jars.restore(a.id);
    expect(svc.jars.get(a.id).balance).toBe(2_000_000);
    expect(svc.jars.get(b.id).balance).toBe(1_000_000);

    // TH2: categoriesTo = C khác balanceTo = B → C không đổi (2tr), B +2tr (3tr)
    svc.jars.softDelete(a.id, { categoriesTo: c.id, balanceTo: b.id });
    const ov2 = svc.jars.list({ month: "2026-11" });
    expect(ov2.jars.find((j) => j.id === c.id)?.balance).toBe(2_000_000);
    expect(ov2.jars.find((j) => j.id === b.id)?.balance).toBe(3_000_000);
    expect(
      ov2.jars.reduce((s, j) => s + j.balance, 0) + (ov2.unallocated ?? 0),
    ).toBe(ov2.balance);

    // Khôi phục A rồi kiểm tra TH3: số dư A âm (-2tr sau 9tr chi)
    svc.jars.restore(a.id);
    tx(an.id, "2026-11-06T12:00:00+07:00", 4_000_000);
    expect(svc.jars.get(a.id).balance).toBe(-2_000_000);
    svc.jars.softDelete(a.id, { categoriesTo: c.id, balanceTo: b.id });
    const ov3 = svc.jars.list({ month: "2026-11" });
    expect(ov3.jars.find((j) => j.id === c.id)?.balance).toBe(2_000_000);
    expect(ov3.jars.find((j) => j.id === b.id)?.balance).toBe(-1_000_000);
    expect(
      ov3.jars.reduce((s, j) => s + j.balance, 0) + (ov3.unallocated ?? 0),
    ).toBe(ov3.balance);
  });

  it("sửa khoản thu đã chia: đổi amount xoá mềm allocate, đổi occurredAt cập nhật allocate, đổi danh mục thu xoá mềm allocate", () => {
    const luong = cat("Lương", "income");
    const thuong = cat("Thưởng", "income");
    const ty = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    svc.jars.saveIncomeRule({
      name: "Mặc định",
      categoryIds: [],
      lines: [
        { jarId: ty.id, kind: "fixed", value: 1_000_000 },
        { jarId: tt.id, kind: "remainder" },
      ],
    });

    const inc = tx(luong.id, "2026-11-05T09:00:00+07:00", 5_000_000);
    svc.jars.applyAllocation(inc.id, [
      { jarId: ty.id, amount: 1_000_000 },
      { jarId: tt.id, amount: 4_000_000 },
    ]);
    expect(svc.jars.listUnallocatedIncome()).toHaveLength(0);

    // 1. Đổi occurredAt → các dòng allocate còn sống cập nhật occurredAt theo (và vẫn ở trạng thái đã chia)
    const updatedDateTx = svc.transactions.update(inc.id, {
      occurredAt: "2026-11-08T10:00:00+07:00",
    });
    expect(svc.jars.listUnallocatedIncome()).toHaveLength(0);
    const allocAfterDate = db
      .select()
      .from(jarEntries)
      .where(eq(jarEntries.sourceTxId, inc.id))
      .all();
    expect(
      allocAfterDate.every(
        (e) =>
          e.deletedAt === null &&
          e.occurredAt === updatedDateTx.occurredAt &&
          e.updatedAt === updatedDateTx.updatedAt,
      ),
    ).toBe(true);

    // 2. Đổi amount → xoá mềm allocate cùng updatedAt và quay lại listUnallocatedIncome
    const updatedAmtTx = svc.transactions.update(inc.id, {
      amount: 6_000_000,
    });
    expect(
      svc.jars.listUnallocatedIncome().map((u) => u.transaction.id),
    ).toEqual([inc.id]);
    const allocAfterAmt = db
      .select()
      .from(jarEntries)
      .where(eq(jarEntries.sourceTxId, inc.id))
      .all();
    expect(
      allocAfterAmt.every(
        (e) =>
          e.deletedAt === updatedAmtTx.updatedAt &&
          e.updatedAt === updatedAmtTx.updatedAt,
      ),
    ).toBe(true);

    // Chia lại theo số mới rồi đổi danh mục thu → xoá mềm allocate và quay lại listUnallocatedIncome
    svc.jars.applyAllocation(inc.id, [
      { jarId: ty.id, amount: 1_000_000 },
      { jarId: tt.id, amount: 5_000_000 },
    ]);
    expect(svc.jars.listUnallocatedIncome()).toHaveLength(0);
    svc.transactions.update(inc.id, { categoryId: thuong.id });
    expect(
      svc.jars.listUnallocatedIncome().map((u) => u.transaction.id),
    ).toEqual([inc.id]);
    expect(svc.jars.get(ty.id).balance).toBe(0);
    expect(svc.jars.get(tt.id).balance).toBe(0);
  });

  it("override trỏ tới hũ đã xoá hoặc đã đóng rơi về hũ danh mục, không làm biến mất khoản chi", () => {
    const cafe = cat("Cafe", "expense");
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tam = svc.jars.create({
      name: "Tạm",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const goal = svc.jars.create({
      name: "Mục tiêu",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 1000,
    });
    svc.jars.setCategoryJar(cafe.id, ht.id);

    const t1 = tx(cafe.id, "2026-11-05T10:00:00+07:00", 150_000);
    const t2 = tx(cafe.id, "2026-11-06T10:00:00+07:00", 250_000);
    svc.jars.setTransactionJar(t1.id, tam.id);
    svc.jars.setTransactionJar(t2.id, goal.id);

    // Xoá hũ `tam` → t1 rơi về `Hưởng thụ` (150k); đóng hũ `goal` (ADR 26) → t2 (250k) ở lại hũ đóng
    svc.jars.softDelete(tam.id);
    svc.jars.update(goal.id, { status: "closed" });

    const ov = svc.jars.list({ month: "2026-11" });
    const htView = ov.jars.find((j) => j.id === ht.id);
    expect(htView?.monthSpent).toBe(150_000);
    // Hưởng thụ nhận bù +150k từ hũ `tam` bị xoá (balanceTo=null) và gánh 150k chi (t1) -> 0; riêng goal đã đóng giữ t2 (250k) nên số dư goal là -250k và đóng bù -250k từ Hưởng thụ -> -250k
    expect(htView?.balance).toBe(-250_000);
    expect(ov.uncategorizedSpend.amount).toBe(0);
  });

  it("kiểm tra mọi giới hạn mục tiêu, công thức thu nhập và lỗi VALIDATION/NOT_FOUND", () => {
    const luong1 = cat("Lương 1", "income");
    const luong2 = cat("Lương 2", "income");
    const chi = cat("Chi", "expense");

    const ty = svc.jars.create({
      name: "Dự phòng",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });

    // Không cho tách mục tiêu từ Dự phòng
    expectCode(
      () =>
        svc.jars.create({
          name: "Sai mẹ",
          kind: "goal",
          parentId: ty.id,
          startDate: "2026-11-01",
          target: 1_000_000,
          deadline: "2027-01-01",
          feedBps: 1000,
        }),
      "VALIDATION",
    );

    // Σ feed_bps của cùng hũ mẹ vẫn không được vượt 10000
    svc.jars.create({
      name: "M1",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 6000,
    });
    expectCode(
      () =>
        svc.jars.create({
          name: "M2 quá %",
          kind: "goal",
          parentId: ht.id,
          startDate: "2026-11-01",
          target: 1_000_000,
          deadline: "2027-01-01",
          feedBps: 4001,
        }),
      "VALIDATION",
    );
    svc.jars.create({
      name: "M2",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 4000,
    });
    svc.jars.create({
      name: "M3",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 5000,
    });
    svc.jars.create({
      name: "M4",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 0,
    });
    svc.jars.create({
      name: "M5",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 0,
    });

    // Công thức: 1 danh mục thu chỉ thuộc 1 công thức, tối đa 1 công thức mặc định
    svc.jars.saveIncomeRule({
      name: "Mặc định 1",
      categoryIds: [],
      lines: [{ jarId: tt.id, kind: "remainder" }],
    });
    expectCode(
      () =>
        svc.jars.saveIncomeRule({
          name: "Mặc định 2",
          categoryIds: [],
          lines: [{ jarId: tt.id, kind: "remainder" }],
        }),
      "VALIDATION",
    );
    svc.jars.saveIncomeRule({
      name: "Lương 1",
      categoryIds: [luong1.id],
      lines: [{ jarId: tt.id, kind: "remainder" }],
    });
    expectCode(
      () =>
        svc.jars.saveIncomeRule({
          name: "Trùng lương 1",
          categoryIds: [luong1.id, luong2.id],
          lines: [{ jarId: tt.id, kind: "remainder" }],
        }),
      "VALIDATION",
    );

    // Không thể chia tiền nếu tổng != amount hoặc dùng giao dịch chi
    const inc = tx(luong1.id, "2026-11-05T09:00:00+07:00", 1_000_000);
    const exp = tx(chi.id, "2026-11-05T09:00:00+07:00", 500_000);
    expectCode(
      () =>
        svc.jars.applyAllocation(inc.id, [{ jarId: tt.id, amount: 900_000 }]),
      "VALIDATION",
    );
    expectCode(
      () =>
        svc.jars.applyAllocation(exp.id, [{ jarId: tt.id, amount: 500_000 }]),
      "VALIDATION",
    );

    // reorder với id lạ → NOT_FOUND
    expectCode(() => svc.jars.reorder([uuid(9999)]), "NOT_FOUND");
  });

  it("trạng thái hiệu lực tính khi đọc và vẫn chặn tổng feed_bps quá 100% mọi mục tiêu chưa đóng", () => {
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const g1 = svc.jars.create({
      name: "G1",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 4000,
    });
    // Đạt G1 → status DB giữ active, trạng thái hiệu lực là enough-for-cycle
    svc.jars.seedJars([{ jarId: g1.id, amount: 1_000_000 }]);
    const g1Full = svc.jars.get(g1.id);
    expect(g1Full.status).toBe("active");
    expect(g1Full.progress?.cycles?.effectiveStatus).toBe("enough-for-cycle");

    // Tạo thêm các mục tiêu; số lượng không còn bị giới hạn
    const g2 = svc.jars.create({
      name: "G2",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-11-01",
      target: 5_000_000,
      deadline: "2027-01-01",
      feedBps: 4000,
    });
    svc.jars.create({
      name: "G3",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-11-01",
      target: 5_000_000,
      deadline: "2027-01-01",
      feedBps: 5000,
    });
    svc.jars.create({
      name: "G4",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-11-01",
      target: 5_000_000,
      deadline: "2027-01-01",
      feedBps: 0,
    });

    // Rút tiền khỏi G1 → missing = 200k, effectiveStatus quay lại saving
    svc.jars.transferBetweenJars({
      fromJarId: g1.id,
      toJarId: ht.id,
      amount: 200_000,
      note: "Rút tạm",
    });
    const g1AfterWithdraw = svc.jars.get(g1.id);
    expect(g1AfterWithdraw.progress?.cycles?.effectiveStatus).toBe("saving");
    expect(g1AfterWithdraw.progress?.cycles?.missing).toBe(200_000);

    // Đổi tên / giữ feedBps không bị chặn; tăng vượt Σ 10000 vẫn bị chặn
    const renamed = svc.jars.update(g2.id, { name: "G2 mới", feedBps: 4000 });
    expect(renamed.name).toBe("G2 mới");
    expect(renamed.feedBps).toBe(4000);
    expectCode(() => svc.jars.update(g2.id, { feedBps: 6001 }), "VALIDATION");
  });

  it("setCategoryJar và setTransactionJar cập nhật đúng tiến độ chi cho kỳ của mục tiêu", () => {
    const an = cat("Ăn uống", "expense");
    const spend = svc.jars.create({
      name: "Chi tiêu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const goal = svc.jars.create({
      name: "Laptop",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 5000,
    });
    svc.jars.seedJars([{ jarId: goal.id, amount: 1_000_000 }]);
    expect(svc.jars.get(goal.id).progress?.cycles?.effectiveStatus).toBe(
      "enough-for-cycle",
    );

    // Gắn khoản chi 300k vào mục tiêu: số dư 700k + đã chi 300k = tiến độ 1tr (vẫn đủ, missing = 0)
    const t1 = tx(an.id, "2026-11-05T10:00:00+07:00", 300_000);
    svc.jars.setTransactionJar(t1.id, goal.id);
    const afterSpend = svc.jars.get(goal.id);
    expect(afterSpend.balance).toBe(700_000);
    expect(afterSpend.progress?.cycles?.spent).toBe(300_000);
    expect(afterSpend.progress?.cycles?.missing).toBe(0);
    expect(afterSpend.progress?.cycles?.effectiveStatus).toBe(
      "enough-for-cycle",
    );

    // Gỡ override chi tiêu khỏi goal → số dư về 1tr, đã chi 0, vẫn đủ
    svc.jars.setTransactionJar(t1.id, null);
    const afterClear = svc.jars.get(goal.id);
    expect(afterClear.balance).toBe(1_000_000);
    expect(afterClear.progress?.cycles?.spent).toBe(0);
    expect(afterClear.progress?.cycles?.missing).toBe(0);

    // Dữ liệu sync gán danh mục vào goal → chuyển danh mục sang spend làm balance về 1tr
    db.insert(schema.jarCategories)
      .values({
        id: jarCategoryId(an.id),
        categoryId: an.id,
        jarId: goal.id,
        updatedAt: "2026-11-18T00:00:00.000Z",
        deletedAt: null,
        origin: "web",
      })
      .onConflictDoUpdate({
        target: schema.jarCategories.id,
        set: { jarId: goal.id, deletedAt: null },
      })
      .run();
    expect(svc.jars.get(goal.id).balance).toBe(700_000);
    svc.jars.setCategoryJar(an.id, spend.id);
    expect(svc.jars.get(goal.id).balance).toBe(1_000_000);
    expect(svc.jars.get(goal.id).progress?.cycles?.effectiveStatus).toBe(
      "enough-for-cycle",
    );
  });

  it("applyAllocation chặn chia vượt phần thiếu mục tiêu; previewAllocation bỏ qua và báo hũ đã xoá (kể cả remainder)", () => {
    const luong = cat("Lương", "income");
    const ty = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const savingFallback = svc.jars.create({
      name: "Tiết kiệm dự phòng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const fallbackGoal = svc.jars.create({
      name: "Mục tiêu dự phòng",
      kind: "goal",
      parentId: savingFallback.id,
      startDate: "2026-11-01",
      target: 5_000_000,
      deadline: "2027-01-01",
      feedBps: 5000,
    });
    const goal = svc.jars.create({
      name: "Xe",
      kind: "goal",
      parentId: tt.id,
      startDate: "2026-11-01",
      target: 1_000_000,
      deadline: "2027-01-01",
      feedBps: 2000,
    });
    svc.jars.seedJars([{ jarId: goal.id, amount: 700_000 }]);

    const inc = tx(luong.id, "2026-11-05T09:00:00+07:00", 1_000_000);
    // Mục tiêu chỉ thiếu 300k, chia 400k vào goal → VALIDATION
    expectCode(
      () =>
        svc.jars.applyAllocation(inc.id, [
          { jarId: tt.id, amount: 600_000 },
          { jarId: goal.id, amount: 400_000 },
        ]),
      "VALIDATION",
    );

    // Chia hợp lệ 300k vào goal → đạt target
    svc.jars.applyAllocation(inc.id, [
      { jarId: tt.id, amount: 700_000 },
      { jarId: goal.id, amount: 300_000 },
    ]);
    // Chia lại cùng khoản thu vẫn hợp lệ (không cộng trùng 300k cũ)
    svc.jars.applyAllocation(inc.id, [
      { jarId: tt.id, amount: 800_000 },
      { jarId: goal.id, amount: 200_000 },
    ]);
    expect(svc.jars.get(goal.id).balance).toBe(900_000);

    // Công thức có hũ remainder bị xoá → phần dư chuyển sang saving mở đầu tiên.
    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [
        { jarId: ty.id, kind: "fixed", value: 400_000 },
        { jarId: savingFallback.id, kind: "percent", value: 1000 },
        { jarId: tt.id, kind: "remainder" },
      ],
    });
    svc.jars.softDelete(tt.id, { balanceTo: ty.id });
    const inc2 = tx(luong.id, "2026-11-06T09:00:00+07:00", 1_000_000);
    const preview = svc.jars.previewAllocation({ txId: inc2.id });
    expect(preview.skippedJarIds).toEqual([tt.id]);
    expect(preview.lines).toEqual([
      { jarId: ty.id, amount: 400_000 },
      { jarId: savingFallback.id, amount: 570_000 },
      { jarId: fallbackGoal.id, amount: 30_000 },
    ]);
    expect(preview.lines.reduce((sum, line) => sum + line.amount, 0)).toBe(
      preview.amount,
    );
    expect(preview.shortfalls).not.toContainEqual({
      jarId: "__deleted_remainder__",
      missing: expect.any(Number),
    });
    expect(svc.jars.applyAllocation(inc2.id, preview.lines)).toHaveLength(3);

    // Không còn saving mở: phần remainder không bị dồn vào dòng cuối và ở Chưa chia.
    svc.jars.softDelete(savingFallback.id, { balanceTo: ty.id });
    const inc3 = tx(luong.id, "2026-11-07T09:00:00+07:00", 1_000_000);
    const withoutSaving = svc.jars.previewAllocation({ txId: inc3.id });
    expect(withoutSaving.skippedJarIds).toEqual([savingFallback.id, tt.id]);
    expect(withoutSaving.lines).toEqual([{ jarId: ty.id, amount: 400_000 }]);
    expect(withoutSaving.shortfalls).toContainEqual({
      jarId: "__deleted_remainder__",
      missing: 600_000,
    });
    expect(
      withoutSaving.lines.reduce((sum, line) => sum + line.amount, 0) +
        withoutSaving.shortfalls.reduce((sum, line) => sum + line.missing, 0),
    ).toBe(withoutSaving.amount);
    expectCode(
      () => svc.jars.applyAllocation(inc3.id, withoutSaving.lines),
      "VALIDATION",
      "Tổng số tiền chia phải bằng đúng số tiền khoản thu",
    );
  });
  it("remainder đã xoá được dồn vào saving dù công thức không có dòng saving", () => {
    const luong = cat("Lương", "income");
    const spend = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const saving = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const deletedRemainder = svc.jars.create({
      name: "Saving cũ",
      kind: "saving",
      startDate: "2026-11-01",
    });
    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [
        { jarId: spend.id, kind: "fixed", value: 400_000 },
        { jarId: deletedRemainder.id, kind: "remainder" },
      ],
    });
    svc.jars.softDelete(deletedRemainder.id, { balanceTo: spend.id });

    const income = tx(luong.id, "2026-11-05T09:00:00+07:00", 1_000_000);
    const preview = svc.jars.previewAllocation({ txId: income.id });
    expect(preview.lines).toEqual([
      { jarId: spend.id, amount: 400_000 },
      { jarId: saving.id, amount: 600_000 },
    ]);
    expect(preview.shortfalls).not.toContainEqual(
      expect.objectContaining({ jarId: "__deleted_remainder__" }),
    );
    expect(preview.lines.reduce((sum, line) => sum + line.amount, 0)).toBe(
      preview.amount,
    );
  });

  it("remainder đã xoá chỉ cộng một lần khi saving có fixed và percent", () => {
    const luong = cat("Lương", "income");
    const spend = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const saving = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const savingPercent = svc.jars.create({
      name: "Tiết kiệm",
      kind: "saving",
      startDate: "2026-11-01",
    });
    const deletedRemainder = svc.jars.create({
      name: "Saving cũ",
      kind: "saving",
      startDate: "2026-11-01",
    });
    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [
        { jarId: spend.id, kind: "fixed", value: 400_000 },
        { jarId: saving.id, kind: "fixed", value: 100_000 },
        { jarId: savingPercent.id, kind: "percent", value: 1000 },
        { jarId: deletedRemainder.id, kind: "remainder" },
      ],
    });
    svc.jars.softDelete(deletedRemainder.id, { balanceTo: spend.id });

    const income = tx(luong.id, "2026-11-05T09:00:00+07:00", 1_000_000);
    const preview = svc.jars.previewAllocation({ txId: income.id });
    expect(preview.lines).toEqual([
      { jarId: spend.id, amount: 400_000 },
      { jarId: saving.id, amount: 550_000 },
      { jarId: savingPercent.id, amount: 50_000 },
    ]);
    expect(preview.lines.reduce((sum, line) => sum + line.amount, 0)).toBe(
      preview.amount,
    );
  });
});

describe("hiệu năng: listJars < 30 ms với 5.000 giao dịch + 200 override + 60 thu đã chia + mượn nợ", () => {
  it("5.000 giao dịch + 200 override + 60 thu đã chia + mượn nợ — trung vị listJars < 30 ms", () => {
    const luong = cat("Lương", "income");
    const cats = Array.from({ length: 20 }, (_, i) => cat(`DM ${i}`));
    const jarList = Array.from({ length: 5 }, (_, i) =>
      svc.jars.create({
        name: `Hũ ${i}`,
        kind: "spend",
        startDate: "2026-01-01",
      }),
    );
    const saving = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-01-01",
    });

    for (let i = 0; i < cats.length; i++) {
      const targetJar = jarList[i % jarList.length];
      const catItem = cats[i];
      if (targetJar && catItem) {
        svc.jars.setCategoryJar(catItem.id, targetJar.id);
      }
    }
    svc.jars.seedJars([
      ...jarList.map((j) => ({ jarId: j.id, amount: 50_000_000 })),
      { jarId: saving.id, amount: 100_000_000 },
    ]);
    svc.checkpoints.create({
      at: "2026-01-01T00:00:00+07:00",
      amount: 400_000_000,
    });

    // ~5.000 giao dịch chi + ~200 override
    const rows: (typeof transactions.$inferInsert)[] = [];
    const ovrRows: (typeof jarOverrides.$inferInsert)[] = [];
    for (let i = 0; i < 5000; i++) {
      const day = 1 + (i % 28);
      const mon = 1 + (Math.floor(i / 28) % 11);
      const txId = uuid(100_000 + i);
      rows.push({
        id: txId,
        occurredAt: `2026-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}T12:00:00+07:00`,
        categoryId: cats[i % cats.length]?.id ?? "",
        amount: 10_000 + (i % 97) * 1000,
        note: null,
        updatedAt: "2026-11-16T05:00:00.000Z",
        deletedAt: null,
        origin: "web",
      });
      if (i < 200) {
        const destJar = jarList[(i + 1) % jarList.length];
        if (destJar) {
          ovrRows.push({
            id: jarOverrideId(txId),
            transactionId: txId,
            jarId: destJar.id,
            updatedAt: "2026-11-16T05:00:00.000Z",
            deletedAt: null,
            origin: "web",
          });
        }
      }
    }
    for (let i = 0; i < rows.length; i += 500) {
      db.insert(transactions)
        .values(rows.slice(i, i + 500))
        .run();
    }
    db.insert(jarOverrides).values(ovrRows).run();

    // ~60 khoản thu đã chia (360 dòng allocate)
    const incRows: (typeof transactions.$inferInsert)[] = [];
    const allocRows: (typeof jarEntries.$inferInsert)[] = [];
    const allJars = [...jarList, saving];
    for (let i = 0; i < 60; i++) {
      const day = 1 + (i % 28);
      const mon = 1 + (i % 11);
      const incId = uuid(200_000 + i);
      const occurredAt = `2026-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}T09:00:00+07:00`;
      incRows.push({
        id: incId,
        occurredAt,
        categoryId: luong.id,
        amount: 6_000_000,
        note: null,
        updatedAt: "2026-11-16T05:00:00.000Z",
        deletedAt: null,
        origin: "web",
      });
      for (const j of allJars) {
        allocRows.push({
          id: jarAllocationEntryId(incId, j.id),
          jarId: j.id,
          kind: "allocate",
          amount: 1_000_000,
          occurredAt,
          sourceTxId: incId,
          transferGroup: null,
          note: null,
          updatedAt: "2026-11-16T05:00:00.000Z",
          deletedAt: null,
          origin: "web",
        });
      }
    }
    db.insert(transactions).values(incRows).run();
    db.insert(jarEntries).values(allocRows).run();

    // Vài khoản mượn nợ
    for (let i = 0; i < 5; i++) {
      svc.loans.create({
        direction: i % 2 === 0 ? "lend" : "borrow",
        person: `Người ${i}`,
        amount: 1_000_000 + i * 500_000,
        occurredAt: "2026-11-05T10:00:00+07:00",
      });
    }

    // Warm-up
    svc.jars.list({ month: "2026-11" });

    const runs: number[] = [];
    for (let i = 0; i < 7; i++) {
      const t0 = performance.now();
      const out = svc.jars.list({ month: "2026-11" });
      runs.push(performance.now() - t0);
      expect(out.jars).toHaveLength(6);
    }
    runs.sort((a, b) => a - b);
    const med = runs[3] ?? 0;
    console.log(
      `[perf] listJars 5000 tx + 200 ovr + 60 alloc + 5 loans: median ${med.toFixed(1)} ms, runs ${runs.map((r) => r.toFixed(1)).join("/")}`,
    );
    expect(med).toBeLessThan(30);
  });
});
