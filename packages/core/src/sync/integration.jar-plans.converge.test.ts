/**
 * Two devices offline on the bill / goal-cycle tabs (ADR 24 / 25, G-03b):
 * deterministic ids make the same fact one row; different facts (paid on
 * one device, skip on the other) both survive — `paid` beating `skip` is a
 * read-time rule (PRD-07 §3.2), not a sync one. Step 5b re-points
 * `jar_bills.category_id` on a duplicate-category merge.
 */
import { jars } from "@jars/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  cat,
  dump,
  expectConverged,
  lwwSheetRecords,
  quiet,
  txn,
} from "./test-support/harness";
import {
  putBill,
  putGoal,
  putJar,
  putMark,
  runAll,
  setupTwoDevices as setup,
  skipCycle,
} from "./test-support/jar-plan-writes";

describe("hội tụ hai máy offline (G-03b)", () => {
  it("(a) A đánh dấu paid, B bỏ qua cùng khoản cùng tháng → cả hai dòng sống ở cả hai máy", async () => {
    const { sheets, web, android } = setup();
    const food = cat(web, "Nhà");
    const ess = putJar(web);
    const bill = putBill(web, ess.id);
    await runAll(web, android);
    const pay = txn(web, food.id, 5_000_000);
    const paid = putMark(web, {
      billId: bill.id,
      month: "2026-12",
      kind: "paid",
      transactionId: pay.id,
    });
    const skip = putMark(android, {
      billId: bill.id,
      month: "2026-12",
      kind: "skip",
    });
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      const live = dump(d.db).jarBillMarks.filter((m) => m.deletedAt === null);
      expect(live.map((m) => m.id).sort()).toEqual([paid.id, skip.id].sort());
    }
  });

  it("(b) hai máy đánh dấu cùng giao dịch cho hai khoản khác → cùng id, LWW giữ bản sau", async () => {
    const { sheets, web, android } = setup();
    const food = cat(web, "Nhà");
    const ess = putJar(web);
    const rent = putBill(web, ess.id, { name: "Tiền nhà" });
    const net = putBill(web, ess.id, { name: "Internet" });
    const pay = txn(web, food.id, 5_000_000);
    await runAll(web, android);
    const m1 = putMark(web, {
      billId: rent.id,
      month: "2026-12",
      kind: "paid",
      transactionId: pay.id,
    });
    const m2 = putMark(android, {
      billId: net.id,
      month: "2026-12",
      kind: "paid",
      transactionId: pay.id,
    });
    expect(m1.id).toBe(m2.id);
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    expect(lwwSheetRecords(sheets).jarBillMarks.rows).toHaveLength(1);
    for (const d of [web, android]) {
      expect(dump(d.db).jarBillMarks).toEqual([m2]);
    }
  });

  it("(c) hai máy cùng bỏ qua một kỳ mục tiêu → một dòng", async () => {
    const { sheets, web, android } = setup();
    const goal = putGoal(web);
    await runAll(web, android);
    const s1 = skipCycle(web, goal.id, "2026-12-01", "2027-03-01");
    const s2 = skipCycle(android, goal.id, "2026-12-01", "2027-03-01");
    expect(s1.id).toBe(s2.id);
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    expect(lwwSheetRecords(sheets).goalCycleMarks.rows).toHaveLength(1);
    for (const d of [web, android]) {
      expect(dump(d.db).goalCycleMarks).toEqual([s2]);
    }
  });

  it("(c') web sửa mục tiêu (đổi mốc kỳ) đan xen Android bỏ qua kỳ cũ → giữ cả hai, dấu bỏ qua gắn mốc cũ", async () => {
    const { sheets, web, android } = setup();
    const goal = putGoal(web);
    await runAll(web, android);
    web.db
      .update(jars)
      .set({
        cycleStart: "2027-03-01",
        deadline: "2027-06-01",
        updatedAt: web.clock.now(),
      })
      .where(eq(jars.id, goal.id))
      .run();
    const skip = skipCycle(android, goal.id, "2026-12-01", "2027-03-01");
    await runAll(android, web, android);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      const s = dump(d.db);
      expect(s.jars[0]).toMatchObject({
        cycleStart: "2027-03-01",
        deadline: "2027-06-01",
      });
      // the mark keeps the old anchor: no effect on the new cycle (read time)
      expect(s.goalCycleMarks).toEqual([skip]);
    }
  });

  it("(d) gộp danh mục trùng tên trỏ category_id của khoản sang danh mục thắng", async () => {
    const { sheets, web, android } = setup();
    const b = cat(android, "Nhà"); // created first → smaller id, wins
    const a = cat(web, "Nhà");
    expect(b.id < a.id).toBe(true);
    const ess = putJar(web);
    const bill = putBill(web, ess.id, { categoryId: a.id });
    const other = putBill(web, ess.id, { name: "Điện", categoryId: null });
    await runAll(web, android, web, android);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      const s = dump(d.db);
      expect(s.cats.find((c) => c.id === a.id)?.deletedAt).not.toBeNull();
      const moved = s.jarBills.find((x) => x.id === bill.id);
      expect(moved?.categoryId).toBe(b.id);
      expect(moved !== undefined && moved.updatedAt > bill.updatedAt).toBe(
        true,
      );
      expect(s.jarBills.find((x) => x.id === other.id)).toEqual(other);
    }
    for (const d of [web, android])
      expect(quiet(await d.runner.run())).toBe(true);
  });
});
