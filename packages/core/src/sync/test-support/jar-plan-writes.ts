/**
 * Direct SQLite writes of the bill / goal-cycle tables for the G-03b sync
 * tests (what the G-03a services do: `updated_at` from the device clock,
 * `origin` = device, deterministic mark ids from `domain/ids.ts`).
 *
 * Test-only (no vitest, per the depcruise rule).
 */
import { goalCycleMarks, jarBillMarks, jarBills, jars } from "@jars/db";
import {
  goalCycleSkipMarkId,
  jarBillPaidMarkId,
  jarBillSkipMarkId,
} from "../../domain/ids";
import { createFakeSheets } from "../../sheets/fake-sheets";
import type { JarRecord } from "../jar-codecs";
import type {
  GoalCycleMarkRecord,
  JarBillMarkRecord,
  JarBillRecord,
} from "../jar-plan-codecs";
import { type Dev, makeClock, makeDev, nextId } from "./harness";

export function putJar(d: Dev, over: Partial<JarRecord> = {}): JarRecord {
  const r: JarRecord = {
    id: nextId(),
    name: "Thiết yếu",
    icon: null,
    color: null,
    kind: "spend",
    parentId: null,
    startDate: "2026-12-01",
    target: null,
    deadline: null,
    feedBps: null,
    feedMonthly: null,
    renewMonths: null,
    cycleStart: null,
    status: "active",
    sortOrder: 0,
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
    ...over,
  };
  d.db.insert(jars).values(r).run();
  return r;
}

/** A recurring goal: every 3 months, current cycle 2026-12-01 → 2027-03-01. */
export function putGoal(d: Dev): JarRecord {
  return putJar(d, {
    name: "Bảo dưỡng xe",
    kind: "goal",
    target: 3_000_000,
    deadline: "2027-03-01",
    feedMonthly: 1_000_000,
    renewMonths: 3,
    cycleStart: "2026-12-01",
  });
}

export function putBill(
  d: Dev,
  jarId: string,
  over: Partial<JarBillRecord> = {},
): JarBillRecord {
  const r: JarBillRecord = {
    id: nextId(),
    jarId,
    name: "Tiền nhà",
    amount: 5_000_000,
    dueDay: 5,
    categoryId: null,
    startMonth: "2026-12",
    endMonth: null,
    sortOrder: 0,
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
    ...over,
  };
  d.db.insert(jarBills).values(r).run();
  return r;
}

/** Upsert by the deterministic id (a re-mark revives / moves the row). */
export function putMark(
  d: Dev,
  m: Pick<JarBillMarkRecord, "billId" | "month"> &
    ({ kind: "paid"; transactionId: string } | { kind: "skip" }),
): JarBillMarkRecord {
  const transactionId = m.kind === "paid" ? m.transactionId : null;
  const r: JarBillMarkRecord = {
    id:
      transactionId !== null
        ? jarBillPaidMarkId(transactionId)
        : jarBillSkipMarkId(m.billId, m.month),
    billId: m.billId,
    month: m.month,
    kind: m.kind,
    transactionId,
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
  };
  d.db
    .insert(jarBillMarks)
    .values(r)
    .onConflictDoUpdate({
      target: jarBillMarks.id,
      set: {
        billId: r.billId,
        month: r.month,
        updatedAt: r.updatedAt,
        origin: r.origin,
        deletedAt: null,
      },
    })
    .run();
  return r;
}

export function skipCycle(
  d: Dev,
  jarId: string,
  cycleStart: string,
  cycleDeadline: string,
): GoalCycleMarkRecord {
  const r: GoalCycleMarkRecord = {
    id: goalCycleSkipMarkId(jarId, cycleStart, cycleDeadline),
    jarId,
    cycleStart,
    cycleDeadline,
    kind: "skip",
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
  };
  d.db
    .insert(goalCycleMarks)
    .values(r)
    .onConflictDoUpdate({
      target: goalCycleMarks.id,
      set: { updatedAt: r.updatedAt, origin: r.origin, deletedAt: null },
    })
    .run();
  return r;
}

/** Runs each device once, in order; throws on a failed cycle. */
export async function runAll(...devs: Dev[]): Promise<void> {
  for (const d of devs) {
    const r = await d.runner.run();
    if (!r.ok) throw new Error(`${d.name}: ${r.error ?? ""}`);
  }
}

/** One fake sheet, one clock, a web and an Android device. */
export function setupTwoDevices() {
  const sheets = createFakeSheets();
  const clock = makeClock();
  const web = makeDev("web", sheets, clock);
  const android = makeDev("android", sheets, clock);
  return { sheets, clock, web, android };
}
