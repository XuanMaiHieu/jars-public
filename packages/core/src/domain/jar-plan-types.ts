import type { JarBillMarkKind, RecordOrigin } from "@jars/db";

/** A fixed monthly bill of a `spend` jar (PRD-07 §3.1, ADR 24). */
export interface JarBill {
  id: string;
  jarId: string;
  name: string;
  /** Integer VND > 0. */
  amount: number;
  /** 1–31; a shorter month uses its last day. */
  dueDay: number;
  /** Used only to suggest matching expenses. */
  categoryId: string | null;
  /** `YYYY-MM`, first month the bill applies. */
  startMonth: string;
  /** `YYYY-MM`, last month (inclusive); null = no end. */
  endMonth: string | null;
  sortOrder: number;
  updatedAt: string;
  deletedAt: string | null;
  origin: RecordOrigin;
}

/** One fact about a bill in one month (PRD-07 §3.2). */
export interface JarBillMark {
  id: string;
  billId: string;
  /** `YYYY-MM`. */
  month: string;
  kind: JarBillMarkKind;
  /** `paid` only: the expense counted for the bill. */
  transactionId: string | null;
  updatedAt: string;
  deletedAt: string | null;
  origin: RecordOrigin;
}

/** A skipped cycle of a recurring goal (PRD-08 §2.4, ADR 25). */
export interface GoalCycleMark {
  id: string;
  jarId: string;
  /** The goal's anchor when the mark was written; stale anchor = no effect. */
  cycleStart: string;
  /** `YYYY-MM-DD`: deadline of the skipped cycle. */
  cycleDeadline: string;
  kind: "skip";
  updatedAt: string;
  deletedAt: string | null;
  origin: RecordOrigin;
}
