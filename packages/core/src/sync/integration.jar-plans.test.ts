/**
 * The bill / goal-cycle tabs end to end (ADR 24 / 25, G-03b): two devices
 * (real migrations, real runner) through one in-memory fake Sheet. Push /
 * pull, display + machine columns, LWW edits, malformed rows. Offline
 * convergence: `integration.jar-plans.converge.test.ts`.
 */
import { jarBills } from "@jars/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  GOAL_CYCLE_MARKS_TAB,
  JAR_BILL_MARKS_TAB,
  JAR_BILLS_TAB,
  TAB_GOAL_CYCLE_MARKS,
  TAB_JAR_BILL_MARKS,
  TAB_JAR_BILLS,
} from "../sheets/specs";
import { cat, dump, expectConverged, quiet, txn } from "./test-support/harness";
import {
  putBill,
  putGoal,
  putJar,
  putMark,
  runAll,
  setupTwoDevices as setup,
  skipCycle,
} from "./test-support/jar-plan-writes";

describe("bill / goal-cycle tabs over the fake sheet (real runner)", () => {
  it("tạo trên web, Android kéo về; cột hiển thị + cột máy; rồi yên", async () => {
    const { sheets, web, android } = setup();
    const rent = cat(web, "Nhà");
    const ess = putJar(web);
    const goal = putGoal(web);
    const bill = putBill(web, ess.id, { categoryId: rent.id });
    const pay = txn(web, rent.id, 5_000_000);
    const paid = putMark(web, {
      billId: bill.id,
      month: "2026-12",
      kind: "paid",
      transactionId: pay.id,
    });
    const skip = putMark(web, {
      billId: bill.id,
      month: "2027-01",
      kind: "skip",
    });
    const gskip = skipCycle(web, goal.id, "2026-12-01", "2027-03-01");

    const r = await web.runner.run();
    // 1 category + 1 transaction + 2 jars + 1 bill + 2 marks + 1 goal mark
    expect(r).toMatchObject({ ok: true, pushed: 8, conflicts: 0 });
    expect(sheets.rows(TAB_JAR_BILLS)).toEqual([
      [...JAR_BILLS_TAB.header],
      [
        "Thiết yếu",
        bill.id,
        ess.id,
        "Tiền nhà",
        5_000_000,
        5,
        rent.id,
        "2026-12",
        "",
        0,
        bill.updatedAt,
        "",
        "web",
      ],
    ]);
    expect(sheets.rows(TAB_JAR_BILL_MARKS)[0]).toEqual([
      ...JAR_BILL_MARKS_TAB.header,
    ]);
    expect(
      sheets
        .rows(TAB_JAR_BILL_MARKS)
        .slice(1)
        .map((row) => row[0]),
    ).toEqual(["Tiền nhà", "Tiền nhà"]);
    expect(sheets.rows(TAB_GOAL_CYCLE_MARKS)).toEqual([
      [...GOAL_CYCLE_MARKS_TAB.header],
      [
        "Bảo dưỡng xe",
        gskip.id,
        goal.id,
        "2026-12-01",
        "2027-03-01",
        "skip",
        gskip.updatedAt,
        "",
        "web",
      ],
    ]);

    await runAll(android);
    const a = dump(android.db);
    expect(a.jarBills).toEqual([bill]);
    expect(a.jarBillMarks).toEqual(
      [paid, skip].sort((x, y) => (x.id < y.id ? -1 : 1)),
    );
    expect(a.goalCycleMarks).toEqual([gskip]);
    expectConverged(sheets, web, android);
    for (const d of [web, android])
      expect(quiet(await d.runner.run())).toBe(true);
  });

  it("sửa / xoá mềm khoản trên Android → web nhận bản mới (LWW)", async () => {
    const { sheets, web, android } = setup();
    const ess = putJar(web);
    const bill = putBill(web, ess.id);
    await runAll(web, android);
    android.db
      .update(jarBills)
      .set({
        amount: 5_500_000,
        updatedAt: android.clock.now(),
        origin: "android",
      })
      .where(eq(jarBills.id, bill.id))
      .run();
    await runAll(android, web);
    expect(dump(web.db).jarBills[0]?.amount).toBe(5_500_000);
    const at = web.clock.now();
    web.db
      .update(jarBills)
      .set({ deletedAt: at, updatedAt: at, origin: "web" })
      .where(eq(jarBills.id, bill.id))
      .run();
    await runAll(web, android);
    expect(dump(android.db).jarBills[0]?.deletedAt).toBe(at);
    expectConverged(sheets, web, android);
  });

  it("dòng gõ tay sai id tất định → MALFORMED, chu kỳ vẫn chạy, máy có dòng đó sửa lại", async () => {
    const { sheets, web, android } = setup();
    const ess = putJar(web);
    const bill = putBill(web, ess.id);
    const skip = putMark(web, {
      billId: bill.id,
      month: "2026-12",
      kind: "skip",
    });
    await runAll(web);
    sheets.editCell(TAB_JAR_BILL_MARKS, "D2", "2027-01"); // month ≠ id
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, conflicts: 1 });
    expect(dump(android.db).jarBillMarks).toEqual([]);
    expect(dump(android.db).jarBills).toEqual([bill]);
    await runAll(web, android);
    expect(web.lastPlan?.conflicts).toContainEqual(
      expect.objectContaining({
        table: "jar_bill_marks",
        id: skip.id,
        repaired: true,
      }),
    );
    expect(dump(android.db).jarBillMarks).toEqual([skip]);
    expectConverged(sheets, web, android);
  });
});
