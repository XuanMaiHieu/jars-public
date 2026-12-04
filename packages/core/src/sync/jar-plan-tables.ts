/**
 * Plain LWW descriptions of the bill / goal-cycle tabs (ADR 24 / 25), spread
 * into `LWW_TABLES` (`lww-tables.ts`). Codecs: `jar-plan-codecs.ts`,
 * `jar-plan-decoders.ts`.
 */
import {
  GOAL_CYCLE_MARKS_RANGE,
  GOAL_CYCLE_MARKS_TAB,
  JAR_BILL_MARKS_RANGE,
  JAR_BILL_MARKS_TAB,
  JAR_BILLS_RANGE,
  JAR_BILLS_TAB,
} from "../sheets/specs";
import {
  encodeGoalCycleMarkRow,
  encodeJarBillMarkRow,
  encodeJarBillRow,
  goalCycleMarkContentEqual,
  jarBillContentEqual,
  jarBillMarkContentEqual,
} from "./jar-plan-codecs";
import {
  decodeGoalCycleMarkRow,
  decodeJarBillMarkRow,
  decodeJarBillRow,
} from "./jar-plan-decoders";

/**
 * Typed as `LwwTableDef` where `LWW_TABLES` spreads it (no annotation here:
 * importing the type from `lww-tables.ts` would make an import cycle).
 */
export const JAR_PLAN_TABLES = {
  jarBills: {
    key: "jarBills",
    table: "jar_bills",
    tab: JAR_BILLS_TAB,
    range: JAR_BILLS_RANGE,
    contentEqual: jarBillContentEqual,
    encode: encodeJarBillRow,
    decode: decodeJarBillRow,
  },
  jarBillMarks: {
    key: "jarBillMarks",
    table: "jar_bill_marks",
    tab: JAR_BILL_MARKS_TAB,
    range: JAR_BILL_MARKS_RANGE,
    contentEqual: jarBillMarkContentEqual,
    encode: encodeJarBillMarkRow,
    decode: decodeJarBillMarkRow,
  },
  goalCycleMarks: {
    key: "goalCycleMarks",
    table: "goal_cycle_marks",
    tab: GOAL_CYCLE_MARKS_TAB,
    range: GOAL_CYCLE_MARKS_RANGE,
    contentEqual: goalCycleMarkContentEqual,
    encode: encodeGoalCycleMarkRow,
    decode: decodeGoalCycleMarkRow,
  },
} as const;

/** Plan / snapshot keys of the three tabs, in `LWW_TABLE_KEYS` order. */
export type JarPlanTableKey = keyof typeof JAR_PLAN_TABLES;
