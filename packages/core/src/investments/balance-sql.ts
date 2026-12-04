import { investmentEntries, investments } from "@jars/db";
import { and, eq, gt, gte, isNull, lt, lte, type SQL, sql } from "drizzle-orm";
import type { JarsDb, JarsTx } from "../db";
import type { NetRange } from "../domain/balance";
import { toVnIso } from "../time";

type Reader = JarsDb | JarsTx;

/** SQL of Σ cash effect: + sell amount, − buy amount (PRD-06 §4). */
export const investEffectSql = sql<
  number | null
>`sum(case when ${investmentEntries.kind} = 'sell' then ${investmentEntries.amount} else -${investmentEntries.amount} end)`;

function sumEffect(db: Reader, conds: SQL[]): number {
  const row = db
    .select({ net: investEffectSql })
    .from(investmentEntries)
    .innerJoin(investments, eq(investments.id, investmentEntries.investmentId))
    .where(
      and(
        isNull(investmentEntries.deletedAt),
        isNull(investments.deletedAt),
        ...conds,
      ),
    )
    .get();
  return Number(row?.net ?? 0);
}

/**
 * Σ cash effect of LIVE entries of LIVE positions in a time range
 * (`investNet`, ADR 21). Same range semantics as `TxAggregate.net` /
 * `loanEntryNet`: stored `occurred_at` is `+07:00`, bounds are normalised
 * and string-compared.
 */
export function investEntryNet(db: Reader, range: NetRange): number {
  const conds: SQL[] = [
    range.untilInclusive
      ? lte(investmentEntries.occurredAt, toVnIso(range.until))
      : lt(investmentEntries.occurredAt, toVnIso(range.until)),
  ];
  if (range.after !== null) {
    conds.push(gt(investmentEntries.occurredAt, toVnIso(range.after)));
  }
  return sumEffect(db, conds);
}

/** Σ effect of entries with `from ≤ occurred_at < to` (month `investNet`). */
export function investEntryNetBetween(
  db: Reader,
  from: string,
  to: string,
): number {
  return sumEffect(db, [
    gte(investmentEntries.occurredAt, toVnIso(from)),
    lt(investmentEntries.occurredAt, toVnIso(to)),
  ]);
}

/**
 * `investNet` from 00:00 of `startDate` (`YYYY-MM-DD`, Vietnam time) to
 * `untilIso` (`+07:00`): what the first `saving` jar receives (like
 * `loanNetSince`).
 */
export function investNetSince(
  db: Reader,
  startDate: string,
  untilIso: string,
  untilInclusive: boolean,
): number {
  return sumEffect(db, [
    gte(investmentEntries.occurredAt, `${startDate}T00:00:00+07:00`),
    untilInclusive
      ? lte(investmentEntries.occurredAt, untilIso)
      : lt(investmentEntries.occurredAt, untilIso),
  ]);
}
