import * as schema from "@jars/db";
import { balanceCheckpoints } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { asc, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { balanceAt } from "../domain/balance";
import type { JarView } from "../domain/types";
import { createTxAggregate } from "./checkpoints";
import { createServices } from "./index";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function sumOpenJars(views: readonly JarView[]): number {
  let total = 0;
  for (const j of views) {
    total += j.balance + sumOpenJars(j.children);
  }
  return total;
}

describe("Bất biến Hũ so với balanceAt độc lập sau từng thao tác", () => {
  it("Σ số dư mọi hũ còn sống (kể cả mục tiêu) + Chưa chia = balanceAt sau mọi thao tác", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    const d = drizzle(sqlite, { schema });
    migrate(d, { migrationsFolder });
    const db: JarsDb = d;

    let seq = 0;
    let clock = 0;
    const nowFn = () =>
      new Date(Date.UTC(2026, 10, 18, 5, 0, 0, clock++)).toISOString();
    const svc = createServices(db, {
      origin: "web",
      now: nowFn,
      newId: () => uuid(++seq),
    });

    function assertInvariant(expectedUnallocated: number) {
      const ov = svc.jars.list({ month: "2026-11" });
      const sortedCps = db
        .select()
        .from(balanceCheckpoints)
        .where(isNull(balanceCheckpoints.deletedAt))
        .orderBy(asc(balanceCheckpoints.at), asc(balanceCheckpoints.id))
        .all();
      const independent = balanceAt(
        sortedCps,
        createTxAggregate(db),
        "2026-11-18T12:00:00+07:00",
      ).balance;

      expect(independent).not.toBeNull();
      expect(ov.balance).toBe(independent);
      expect(ov.unallocated).toBe(expectedUnallocated);
      expect(sumOpenJars(ov.jars) + (ov.unallocated ?? 0)).toBe(independent);
      expect(sumOpenJars(ov.jars) + expectedUnallocated).toBe(independent);
    }

    const luong = svc.categories.create({ name: "Lương", type: "income" });
    const an = svc.categories.create({ name: "Ăn uống", type: "expense" });
    const cafe = svc.categories.create({ name: "Cafe", type: "expense" });

    svc.checkpoints.create({
      at: "2026-11-01T00:00:00+07:00",
      amount: 50_000_000,
    });
    const ty = svc.jars.create({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-05",
    });
    const ht = svc.jars.create({
      name: "Hưởng thụ",
      kind: "spend",
      startDate: "2026-11-05",
    });
    const tt = svc.jars.create({
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2026-11-05",
    });
    const goal = svc.jars.create({
      name: "Đồng hồ",
      kind: "goal",
      parentId: ht.id,
      startDate: "2026-11-05",
      target: 3_000_000,
      deadline: "2027-06-01",
      feedBps: 5000,
    });
    svc.jars.setCategoryJar(an.id, ty.id);
    svc.jars.setCategoryJar(cafe.id, ht.id);

    let unalloc = 50_000_000;
    assertInvariant(unalloc);

    // 1. Chi trước start_date (03/11) → giảm số dư, giảm Chưa chia, hũ không đổi
    svc.transactions.create({
      occurredAt: "2026-11-03T12:00:00+07:00",
      categoryId: an.id,
      amount: 1_000_000,
    });
    unalloc -= 1_000_000;
    assertInvariant(unalloc);

    // 2. Seed vào các hũ
    svc.jars.seedJars([
      { jarId: ty.id, amount: 10_000_000 },
      { jarId: ht.id, amount: 5_000_000 },
      { jarId: tt.id, amount: 20_000_000 },
    ]);
    unalloc -= 35_000_000;
    assertInvariant(unalloc);

    // 3. Allocate có mục tiêu (bước 4 tách từ Hưởng thụ -> Đồng hồ)
    svc.jars.saveIncomeRule({
      name: "Lương",
      categoryIds: [luong.id],
      lines: [
        { jarId: ty.id, kind: "fixed", value: 4_000_000 },
        { jarId: ht.id, kind: "fixed", value: 2_000_000 },
        { jarId: tt.id, kind: "remainder" },
      ],
    });
    const inc = svc.transactions.create({
      occurredAt: "2026-11-06T09:00:00+07:00",
      categoryId: luong.id,
      amount: 10_000_000,
    });
    unalloc += 10_000_000;
    assertInvariant(unalloc);

    const preview = svc.jars.previewAllocation({ txId: inc.id });
    svc.jars.applyAllocation(inc.id, preview.lines);
    unalloc -= 10_000_000;
    assertInvariant(unalloc);

    // 3a. Sửa số tiền đã chia sẽ trả phần chia về Chưa chia; chia lại rồi xoá
    // và khôi phục khoản thu phải đưa đúng số tiền về các hũ mỗi lần.
    svc.transactions.update(inc.id, { amount: 11_000_000 });
    unalloc += 11_000_000;
    assertInvariant(unalloc);
    const editedPreview = svc.jars.previewAllocation({ txId: inc.id });
    svc.jars.applyAllocation(inc.id, editedPreview.lines);
    unalloc -= 11_000_000;
    assertInvariant(unalloc);
    svc.transactions.softDelete(inc.id);
    assertInvariant(unalloc);
    svc.transactions.restore(inc.id);
    assertInvariant(unalloc);

    // 4. Transfer giữa 2 hũ
    svc.jars.transferBetweenJars({
      fromJarId: tt.id,
      toJarId: ty.id,
      amount: 500_000,
      note: "Bù",
    });
    assertInvariant(unalloc);

    // 5. Chi sau start_date & override sang mục tiêu
    const txCafe = svc.transactions.create({
      occurredAt: "2026-11-07T12:00:00+07:00",
      categoryId: cafe.id,
      amount: 400_000,
    });
    assertInvariant(unalloc);
    svc.jars.setTransactionJar(txCafe.id, goal.id);
    assertInvariant(unalloc);

    // 6. Đổi hũ danh mục (an: Thiết yếu -> Hưởng thụ)
    const txAn = svc.transactions.create({
      occurredAt: "2026-11-08T12:00:00+07:00",
      categoryId: an.id,
      amount: 600_000,
    });
    expect(txAn.id).toBeDefined();
    assertInvariant(unalloc);
    svc.jars.setCategoryJar(an.id, ht.id);
    assertInvariant(unalloc);

    // 7. Đóng mục tiêu (khi đang có chi override gắn vào mục tiêu)
    svc.jars.update(goal.id, { status: "closed" });
    assertInvariant(unalloc);

    // 8. Xoá hũ có danh mục & khôi phục hũ
    svc.jars.softDelete(ty.id, { balanceTo: tt.id, categoriesTo: ht.id });
    assertInvariant(unalloc);
    svc.jars.restore(ty.id);
    assertInvariant(unalloc);

    // 9. Cho mượn sau start_date (tính vào hũ Tăng trưởng, Chưa chia giữ nguyên)
    svc.loans.create({
      direction: "lend",
      person: "Bạn",
      amount: 3_000_000,
      occurredAt: "2026-11-10T10:00:00+07:00",
    });
    assertInvariant(unalloc);

    // 10. Mua / bán vàng (PRD-06 §4): Số dư tiền mặt đổi, chỉ hũ Tăng trưởng
    // (saving đầu tiên) nhận investNet, Chưa chia giữ nguyên.
    const growth = () => {
      const v = svc.jars
        .list({ month: "2026-11" })
        .jars.find((j) => j.id === tt.id);
      if (!v) throw new Error("Tăng trưởng missing");
      return v;
    };
    const ttBefore = growth().balance;
    const gold = svc.investments.create({ product: "ring" });
    const buy = svc.investments.addEntry(gold.id, {
      kind: "buy",
      qtyMilli: 2_000,
      amount: 16_600_000,
      occurredAt: "2026-11-12T10:00:00+07:00",
    }).entries[0];
    assertInvariant(unalloc);
    expect(growth()).toMatchObject({
      balance: ttBefore - 16_600_000,
      investNet: -16_600_000,
    });
    for (const j of svc.jars.list({ month: "2026-11" }).jars) {
      if (j.id !== tt.id) expect(j.investNet).toBe(0);
    }
    const sell = svc.investments
      .addEntry(gold.id, {
        kind: "sell",
        qtyMilli: 500,
        amount: 4_300_000,
        occurredAt: "2026-11-14T10:00:00+07:00",
      })
      .entries.find((e) => e.kind === "sell");
    assertInvariant(unalloc);
    expect(growth().investNet).toBe(-16_600_000 + 4_300_000);
    if (!buy || !sell) throw new Error("entries missing");
    svc.investments.updateEntry(buy.id, { amount: 16_000_000 });
    assertInvariant(unalloc);
    svc.investments.deleteEntry(sell.id);
    assertInvariant(unalloc);
    svc.investments.restoreEntry(sell.id);
    assertInvariant(unalloc);
    svc.investments.softDelete(gold.id);
    assertInvariant(unalloc);
    expect(growth()).toMatchObject({ balance: ttBefore, investNet: 0 });
    svc.investments.restore(gold.id);
    assertInvariant(unalloc);
    expect(growth().investNet).toBe(-16_000_000 + 4_300_000);
    // sổ hũ: tháng 11 của Tăng trưởng có số dư cuối tháng gồm investNet
    const detail = svc.jars.get(tt.id, { month: "2026-11" });
    expect(detail.investNet).toBe(-16_000_000 + 4_300_000);
    expect(detail.history.at(-1)?.balance).toBe(detail.balance);
  });

  it("xoá hũ chuyển danh mục giữ nguyên số dư hũ nhận dù start_date khác nhau", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    const d = drizzle(sqlite, { schema });
    migrate(d, { migrationsFolder });
    const db: JarsDb = d;
    let seq = 0;
    let clock = 0;
    const svc = createServices(db, {
      origin: "web",
      now: () =>
        new Date(Date.UTC(2026, 10, 18, 5, 0, 0, clock++)).toISOString(),
      newId: () => uuid(++seq),
    });
    svc.checkpoints.create({
      at: "2026-11-01T00:00:00+07:00",
      amount: 20_000_000,
    });

    function checkDelete(startA: string, startC: string, amount: number) {
      const category = svc.categories.create({
        name: `Chi ${startA}`,
        type: "expense",
      });
      const a = svc.jars.create({
        name: `A ${startA}`,
        kind: "spend",
        startDate: startA,
      });
      const c = svc.jars.create({
        name: `C ${startC}`,
        kind: "spend",
        startDate: startC,
      });
      svc.jars.seedJars([
        { jarId: a.id, amount: 2_000_000 },
        { jarId: c.id, amount: 3_000_000 },
      ]);
      svc.jars.setCategoryJar(category.id, a.id);
      svc.transactions.create({
        occurredAt: "2026-11-05T12:00:00+07:00",
        categoryId: category.id,
        amount,
      });
      const before = svc.jars.get(c.id).balance;
      const sumBefore = svc.jars.list({ month: "2026-11" });
      svc.jars.softDelete(a.id, { categoriesTo: c.id, balanceTo: null });
      expect(svc.jars.get(c.id).balance).toBe(before);
      const after = svc.jars.list({ month: "2026-11" });
      expect(sumOpenJars(after.jars) + (after.unallocated ?? 0)).toBe(
        after.balance,
      );
      expect(sumOpenJars(sumBefore.jars) + (sumBefore.unallocated ?? 0)).toBe(
        sumBefore.balance,
      );
      svc.jars.restore(a.id);
      expect(svc.jars.get(c.id).balance).toBe(before);
    }

    // C bắt đầu sau giao dịch: A gánh chi đó nên C không nhận bù.
    checkDelete("2026-11-01", "2026-11-15", 400_000);
    // C bắt đầu trước A và giao dịch: C nhận bù đúng phần chi mà nó sẽ gánh.
    checkDelete("2026-11-10", "2026-11-01", 600_000);
  });
});
