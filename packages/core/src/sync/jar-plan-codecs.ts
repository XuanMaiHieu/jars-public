/**
 * Codecs + content equality of the bill / goal-cycle tabs (ADR 24 / 25,
 * PRD-07 §4, PRD-08 §4): `jar_bills`, `jar_bill_marks`, `goal_cycle_marks`.
 * Plain LWW tables (`jar-plan-tables.ts` registers them in `LWW_TABLES`).
 *
 * A row = one display column on the left (jar / bill name; written, never
 * read) + the machine columns in `*_SYNC_COLUMNS` order.
 *
 * Decoders (pull checks, deterministic mark ids) live in
 * `jar-plan-decoders.ts`. Two devices writing the same mark share its id,
 * so LWW keeps one row.
 * `paid` beating `skip` for the same bill / month is a read-time rule
 * (PRD-07 §3.2): both rows are kept as is here.
 */
import {
  GOAL_CYCLE_MARK_SYNC_COLUMNS,
  type GoalCycleMarkSyncColumn,
  JAR_BILL_MARK_SYNC_COLUMNS,
  JAR_BILL_SYNC_COLUMNS,
  type JarBillMarkSyncColumn,
  type JarBillSyncColumn,
} from "@jars/db";
import type {
  GoalCycleMark,
  JarBill,
  JarBillMark,
} from "../domain/jar-plan-types";
import { cell, type SheetCell } from "./codec-cells";
import { sameInstant } from "./instant";
import type { JarDisplayLookup } from "./jar-codecs";

export type JarBillRecord = JarBill;
export type JarBillMarkRecord = JarBillMark;
export type GoalCycleMarkRecord = GoalCycleMark;

/** Record type of each tab, by plan / snapshot key (part of `LwwRecords`). */
export interface JarPlanRecords {
  jarBills: JarBillRecord;
  jarBillMarks: JarBillMarkRecord;
  goalCycleMarks: GoalCycleMarkRecord;
}

/** What the display columns of these tabs look up (final state of the cycle). */
type Meta = Pick<JarBill, "origin" | "updatedAt" | "deletedAt">;

export interface JarPlanDisplayLookup
  extends Pick<JarDisplayLookup, "jarName"> {
  billName(id: string): string | undefined;
}

const NO_LOOKUP: JarPlanDisplayLookup = {
  jarName: () => undefined,
  billName: () => undefined,
};

// ---------------------------------------------------------------------------
// content equality (timestamps compared as instants)

export function jarBillContentEqual(
  a: JarBillRecord,
  b: JarBillRecord,
): boolean {
  return (
    a.id === b.id &&
    a.jarId === b.jarId &&
    a.name === b.name &&
    a.amount === b.amount &&
    a.dueDay === b.dueDay &&
    a.categoryId === b.categoryId &&
    a.startMonth === b.startMonth &&
    a.endMonth === b.endMonth &&
    a.sortOrder === b.sortOrder &&
    sameMeta(a, b)
  );
}

export function jarBillMarkContentEqual(
  a: JarBillMarkRecord,
  b: JarBillMarkRecord,
): boolean {
  return (
    a.id === b.id &&
    a.billId === b.billId &&
    a.month === b.month &&
    a.kind === b.kind &&
    a.transactionId === b.transactionId &&
    sameMeta(a, b)
  );
}

export function goalCycleMarkContentEqual(
  a: GoalCycleMarkRecord,
  b: GoalCycleMarkRecord,
): boolean {
  return (
    a.id === b.id &&
    a.jarId === b.jarId &&
    a.cycleStart === b.cycleStart &&
    a.cycleDeadline === b.cycleDeadline &&
    a.kind === b.kind &&
    sameMeta(a, b)
  );
}

// ---------------------------------------------------------------------------
// encode

export function encodeJarBillRow(
  b: JarBillRecord,
  lookup: JarPlanDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<JarBillSyncColumn, string | number | null> = {
    id: b.id,
    jar_id: b.jarId,
    name: b.name,
    amount: b.amount,
    due_day: b.dueDay,
    category_id: b.categoryId,
    start_month: b.startMonth,
    end_month: b.endMonth,
    sort_order: b.sortOrder,
    updated_at: b.updatedAt,
    deleted_at: b.deletedAt,
    origin: b.origin,
  };
  return [
    lookup.jarName(b.jarId) ?? "",
    ...JAR_BILL_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeJarBillMarkRow(
  m: JarBillMarkRecord,
  lookup: JarPlanDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<JarBillMarkSyncColumn, string | null> = {
    id: m.id,
    bill_id: m.billId,
    month: m.month,
    kind: m.kind,
    transaction_id: m.transactionId,
    updated_at: m.updatedAt,
    deleted_at: m.deletedAt,
    origin: m.origin,
  };
  return [
    lookup.billName(m.billId) ?? "",
    ...JAR_BILL_MARK_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeGoalCycleMarkRow(
  m: GoalCycleMarkRecord,
  lookup: JarPlanDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<GoalCycleMarkSyncColumn, string | null> = {
    id: m.id,
    jar_id: m.jarId,
    cycle_start: m.cycleStart,
    cycle_deadline: m.cycleDeadline,
    kind: m.kind,
    updated_at: m.updatedAt,
    deleted_at: m.deletedAt,
    origin: m.origin,
  };
  return [
    lookup.jarName(m.jarId) ?? "",
    ...GOAL_CYCLE_MARK_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

// ---------------------------------------------------------------------------
// helpers

function sameMeta(a: Meta, b: Meta): boolean {
  return (
    a.origin === b.origin &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}
