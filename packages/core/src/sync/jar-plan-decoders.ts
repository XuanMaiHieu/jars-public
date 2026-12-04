/**
 * Decoders of the bill / goal-cycle tabs (ADR 24 / 25): sync-protocol §2
 * checks on pull. A machine cell that does not decode, or a mark id that
 * is not the deterministic one, → `malformed` (`MALFORMED_REMOTE_ROW`).
 */
import {
  GOAL_CYCLE_MARK_KINDS,
  GOAL_CYCLE_MARK_SYNC_COLUMNS,
  JAR_BILL_MARK_KINDS,
  JAR_BILL_MARK_SYNC_COLUMNS,
  JAR_BILL_SYNC_COLUMNS,
  type JarBillSyncColumn,
} from "@jars/db";
import {
  goalCycleSkipMarkId,
  jarBillPaidMarkId,
  jarBillSkipMarkId,
} from "../domain/ids";
import { monthSchema } from "../domain/schemas";
import { jarBillInputSchema } from "../domain/schemas.jar-plans";
import {
  GOAL_CYCLE_MARK_DISPLAY_COLUMNS,
  JAR_BILL_DISPLAY_COLUMNS,
  JAR_BILL_MARK_DISPLAY_COLUMNS,
} from "../sheets/specs";
import { type DecodeResult, Reader } from "./codec-cells";
import { preCheck } from "./jar-codecs";
import type {
  GoalCycleMarkRecord,
  JarBillMarkRecord,
  JarBillRecord,
} from "./jar-plan-codecs";

const BILL_OFFSET = JAR_BILL_DISPLAY_COLUMNS.length;
const MARK_OFFSET = JAR_BILL_MARK_DISPLAY_COLUMNS.length;
const GOAL_MARK_OFFSET = GOAL_CYCLE_MARK_DISPLAY_COLUMNS.length;
const DUE_DAY_MAX = 31;
const billNameSchema = jarBillInputSchema.shape.name;

export function decodeJarBillRow(
  cells: readonly unknown[],
): DecodeResult<JarBillRecord> {
  const pre = preCheck(cells, BILL_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, JAR_BILL_SYNC_COLUMNS, BILL_OFFSET);
  const id = r.uuid("id");
  const jarId = r.uuid("jar_id");
  const name = billName(r);
  const amount = r.positiveAmount("amount");
  const dueDayCell = r.integer("due_day", null);
  if (dueDayCell !== null && (dueDayCell < 1 || dueDayCell > DUE_DAY_MAX)) {
    r.errors.push(`due_day: must be 1–${DUE_DAY_MAX} (got ${dueDayCell})`);
  }
  const dueDay = dueDayCell ?? 0;
  const categoryId = r.optionalUuid("category_id");
  const startMonth = month(r, "start_month");
  const endMonth = r.text("end_month") === null ? null : month(r, "end_month");
  if (endMonth !== null && endMonth < startMonth) {
    r.errors.push("end_month: before start_month");
  }
  const sortOrder = r.integer("sort_order", 0) ?? 0;
  if (sortOrder < 0) r.errors.push("sort_order: negative");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: {
      id,
      jarId,
      name,
      amount,
      dueDay,
      categoryId,
      startMonth,
      endMonth,
      sortOrder,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeJarBillMarkRow(
  cells: readonly unknown[],
): DecodeResult<JarBillMarkRecord> {
  const pre = preCheck(cells, MARK_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, JAR_BILL_MARK_SYNC_COLUMNS, MARK_OFFSET);
  const id = r.uuid("id");
  const billId = r.uuid("bill_id");
  const m = month(r, "month");
  const kind = r.oneOf("kind", JAR_BILL_MARK_KINDS);
  const transactionId = r.optionalUuid("transaction_id");
  if ((kind === "paid") !== (transactionId !== null)) {
    r.errors.push("transaction_id: required for paid, empty for skip");
  }
  if (r.errors.length === 0) {
    const expected =
      transactionId !== null
        ? jarBillPaidMarkId(transactionId)
        : jarBillSkipMarkId(billId, m);
    if (id !== expected) r.errors.push(`id: not the deterministic ${kind} id`);
  }
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: {
      id,
      billId,
      month: m,
      kind,
      transactionId,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeGoalCycleMarkRow(
  cells: readonly unknown[],
): DecodeResult<GoalCycleMarkRecord> {
  const pre = preCheck(cells, GOAL_MARK_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, GOAL_CYCLE_MARK_SYNC_COLUMNS, GOAL_MARK_OFFSET);
  const id = r.uuid("id");
  const jarId = r.uuid("jar_id");
  const cycleStart = r.date("cycle_start");
  const cycleDeadline = r.date("cycle_deadline");
  const kind = r.oneOf("kind", GOAL_CYCLE_MARK_KINDS);
  if (r.errors.length === 0 && cycleDeadline < cycleStart) {
    r.errors.push("cycle_deadline: before cycle_start");
  }
  if (
    r.errors.length === 0 &&
    id !== goalCycleSkipMarkId(jarId, cycleStart, cycleDeadline)
  ) {
    r.errors.push("id: not goalCycleSkipMarkId(jar_id, start, deadline)");
  }
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: {
      id,
      jarId,
      cycleStart,
      cycleDeadline,
      kind,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

/** Bill name per `jarBillInputSchema` (normalised, 1–40 characters). */
function billName(r: Reader<JarBillSyncColumn>): string {
  const raw = r.required("name");
  const parsed = billNameSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  if (raw !== "") r.errors.push(`name: invalid "${raw}"`);
  return raw;
}

/** Required `YYYY-MM`. */
function month<C extends string>(r: Reader<C>, col: C): string {
  const v = r.required(col);
  if (v !== "" && !monthSchema.safeParse(v).success) {
    r.errors.push(`${col}: not a month YYYY-MM "${v}"`);
  }
  return v;
}
