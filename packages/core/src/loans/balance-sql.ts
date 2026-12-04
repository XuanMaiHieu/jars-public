import { loanEntries, loans } from "@jars/db";
import { and, eq, gt, gte, isNull, lt, lte, type SQL, sql } from "drizzle-orm";
import type { JarsDb, JarsTx } from "../db";
import { toVnIso } from "../time";

type Reader = JarsDb | JarsTx;

export interface LoanNetRange {
  /** Exclusive lower bound (ISO). null = from the beginning. */
  after: string | null;
  until: string;
  untilInclusive: boolean;
}

/**
 * SQL of Σ balance effect of loan entries (rows joined with `loans`):
 * lend+principal −, lend+repayment +, borrow+principal +, borrow+repayment −,
 * forgive 0.
 */
export const loanEffectSql = sql<
  number | null
>`sum(case when ${loanEntries.kind} = 'forgive' then 0 when (${loans.direction} = 'lend') = (${loanEntries.kind} = 'repayment') then ${loanEntries.amount} else -${loanEntries.amount} end)`;

function sumEffect(db: Reader, conds: SQL[]): number {
  const row = db
    .select({ net: loanEffectSql })
    .from(loanEntries)
    .innerJoin(loans, eq(loans.id, loanEntries.loanId))
    .where(and(...conds))
    .get();
  return Number(row?.net ?? 0);
}

/**
 * Σ balance effect of LIVE entries of LIVE loans in a time range
 * (PRD-05 §2): lend+principal −, lend+repayment +, borrow+principal +,
 * borrow+repayment −, forgive 0. Same range semantics as `TxAggregate.net`:
 * stored `occurred_at` is `+07:00`, bounds are normalised and string-compared.
 */
export function loanEntryNet(db: Reader, range: LoanNetRange): number {
  const conds: SQL[] = [
    isNull(loanEntries.deletedAt),
    isNull(loans.deletedAt),
    range.untilInclusive
      ? lte(loanEntries.occurredAt, toVnIso(range.until))
      : lt(loanEntries.occurredAt, toVnIso(range.until)),
  ];
  if (range.after !== null) {
    conds.push(gt(loanEntries.occurredAt, toVnIso(range.after)));
  }
  return sumEffect(db, conds);
}

/** Σ effect of entries with `from ≤ occurred_at < to` (month `loanNet`). */
export function loanEntryNetBetween(
  db: Reader,
  from: string,
  to: string,
): number {
  return sumEffect(db, [
    isNull(loanEntries.deletedAt),
    isNull(loans.deletedAt),
    gte(loanEntries.occurredAt, toVnIso(from)),
    lt(loanEntries.occurredAt, toVnIso(to)),
  ]);
}
