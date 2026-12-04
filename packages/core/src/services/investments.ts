/**
 * Đầu tư (PRD-06, ADR 21): positions, buy / sell entries, end-of-day prices.
 * Held quantity, weighted-average cost, value, P/L and "Tổng tài sản" are
 * computed on read (pure rules in `../investments`), never stored.
 */
import {
  assetPrices,
  balanceCheckpoints,
  categories,
  investmentEntries,
  investments,
  loanEntries,
  loans,
  transactions,
} from "@jars/db";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  lt,
  lte,
  max,
  min,
  type SQL,
  sql,
} from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../db";
import { dailyClosingBalances } from "../domain/balance";
import { JarsError } from "../domain/errors";
import { assetPriceId } from "../domain/ids";
import {
  assetPriceInputSchema,
  assetPriceQuerySchema,
  investmentEntryInputSchema,
  investmentEntryPatchSchema,
  investmentInputSchema,
  investmentPatchSchema,
  investmentSeriesRangeSchema,
  monthSchema,
} from "../domain/schemas";
import type {
  AssetPrice,
  Investment,
  InvestmentDetail,
  InvestmentEntry,
  InvestmentEntryListItem,
  InvestmentOverview,
  InvestmentSeries,
  InvestmentSeriesRange,
  InvestmentView,
} from "../domain/types";
import { investEffectSql } from "../investments/balance-sql";
import { defaultInvestmentName } from "../investments/labels";
import {
  averageCostPerChi,
  averageCostPerUnit,
  computePosition,
  firstNegativeHolding,
  formatQtyMilli,
  investmentEntryEffect,
  valueAtPrice,
} from "../investments/position";
import {
  daysBetweenInclusive,
  investValueSeries,
  isPriceStale,
  type PricePoint,
  priceOnOrBefore,
  shiftMonths,
  sortPricePoints,
  todayPriceChange,
} from "../investments/valuation";
import { loanEffectSql } from "../loans/balance-sql";
import { addDays } from "../stats/period";
import { bumpedTimestamp, compareInstants, sameInstant } from "../sync/instant";
import { monthRange, toVnIso } from "../time";
import { createCheckpointService, createTxAggregate } from "./checkpoints";
import {
  normalizeVnInstant,
  parseOrThrow,
  type ServiceContext,
} from "./context";

type Reader = JarsDb | JarsTx;

const priceKey = (provider: string, product: string) =>
  `${provider}:${product}`;

function liveInvestment(r: Reader, id: string): Investment {
  const row = r
    .select()
    .from(investments)
    .where(and(eq(investments.id, id), isNull(investments.deletedAt)))
    .get();
  if (!row) throw new JarsError("NOT_FOUND", `Investment ${id} not found`);
  return row;
}

/** Live entries of one position, newest first. */
function liveEntries(r: Reader, investmentId: string): InvestmentEntry[] {
  return r
    .select()
    .from(investmentEntries)
    .where(
      and(
        eq(investmentEntries.investmentId, investmentId),
        isNull(investmentEntries.deletedAt),
      ),
    )
    .orderBy(
      desc(investmentEntries.occurredAt),
      desc(investmentEntries.updatedAt),
      desc(investmentEntries.id),
    )
    .all();
}

/** Live prices grouped by `provider:product`, each sorted by date. */
function livePricesByKey(
  r: Reader,
  only?: Pick<Investment, "provider" | "product">,
): Map<string, AssetPrice[]> {
  const conds: SQL[] = [isNull(assetPrices.deletedAt)];
  if (only !== undefined) {
    conds.push(eq(assetPrices.provider, only.provider));
    conds.push(eq(assetPrices.product, only.product));
  }
  const rows = r
    .select()
    .from(assetPrices)
    .where(and(...conds))
    .all();
  const out = new Map<string, AssetPrice[]>();
  for (const p of rows) {
    const k = priceKey(p.provider, p.product);
    const list = out.get(k);
    if (list) list.push(p);
    else out.set(k, [p]);
  }
  for (const [k, list] of out) out.set(k, sortPricePoints(list));
  return out;
}

/** Held quantity must never go below 0 (PRD-06 §8 #1, #2) → VALIDATION. */
function assertNeverNegative(entries: readonly InvestmentEntry[]): void {
  const bad = firstNegativeHolding(entries);
  if (bad === null) return;
  const before = bad.heldMilli + bad.entry.qtyMilli;
  throw new JarsError(
    "VALIDATION",
    `Bán quá số đang giữ: lúc đó chỉ còn ${formatQtyMilli(Math.max(0, before))}`,
    { details: { entryId: bad.entry.id, heldMilli: bad.heldMilli } },
  );
}

function buildView(
  inv: Investment,
  entries: readonly InvestmentEntry[],
  sortedPrices: readonly PricePoint[],
  now: string,
  today: string,
): InvestmentView {
  const s = computePosition(entries);
  const held = Math.max(0, s.heldMilli);
  const cost = held > 0 ? s.cost : 0;
  const latest = priceOnOrBefore(sortedPrices, today);
  const noPrice = latest === undefined;
  const value =
    held <= 0
      ? 0
      : latest === undefined
        ? cost
        : valueAtPrice(held, latest.buy, inv.asset);
  const unrealizedPnl = noPrice ? null : value - cost;
  let firstAt: string | null = null;
  let lastAt: string | null = null;
  for (const e of entries) {
    if (firstAt === null || compareInstants(e.occurredAt, firstAt) < 0) {
      firstAt = e.occurredAt;
    }
    if (lastAt === null || compareInstants(e.occurredAt, lastAt) > 0) {
      lastAt = e.occurredAt;
    }
  }
  return {
    ...inv,
    heldMilli: held,
    cost,
    // Kept for gold clients. For silver this is still the compatible per-chỉ
    // value; consumers of a silver quote (VND/lượng) must use avgCostPerUnit.
    avgCostPerChi: averageCostPerChi({ ...s, heldMilli: held, cost }),
    avgCostPerUnit: averageCostPerUnit(
      { ...s, heldMilli: held, cost },
      inv.asset,
    ),
    realizedPnl: s.realizedPnl,
    totalBought: s.totalBought,
    totalSold: s.totalSold,
    investNet: s.totalSold - s.totalBought,
    price:
      latest === undefined
        ? null
        : {
            date: latest.date,
            buy: latest.buy,
            sell: latest.sell,
            fetchedAt: latest.fetchedAt,
            stale: isPriceStale(latest.fetchedAt, now),
          },
    noPrice,
    value,
    unrealizedPnl,
    unrealizedPct:
      unrealizedPnl === null || cost <= 0 ? null : (unrealizedPnl / cost) * 100,
    todayChange: todayPriceChange(held, sortedPrices, today, inv.asset),
    entryCount: entries.length,
    firstAt,
    lastAt,
  };
}

/** Σ per Vietnam day of signed money movements (`+07:00` occurred_at). */
function dailyNetMap(
  r: Reader,
  fromIso: string,
  toIso: string,
): Map<string, number> {
  const out = new Map<string, number>();
  const add = (rows: { day: string; net: number | null }[]) => {
    for (const row of rows) {
      out.set(row.day, (out.get(row.day) ?? 0) + Number(row.net ?? 0));
    }
  };
  const txDay = sql<string>`substr(${transactions.occurredAt}, 1, 10)`;
  add(
    r
      .select({
        day: txDay,
        net: sql<
          number | null
        >`sum(case when ${categories.type} = 'income' then ${transactions.amount} else -${transactions.amount} end)`,
      })
      .from(transactions)
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(
          isNull(transactions.deletedAt),
          gte(transactions.occurredAt, fromIso),
          lt(transactions.occurredAt, toIso),
        ),
      )
      .groupBy(txDay)
      .all(),
  );
  const loanDay = sql<string>`substr(${loanEntries.occurredAt}, 1, 10)`;
  add(
    r
      .select({ day: loanDay, net: loanEffectSql })
      .from(loanEntries)
      .innerJoin(loans, eq(loans.id, loanEntries.loanId))
      .where(
        and(
          isNull(loanEntries.deletedAt),
          isNull(loans.deletedAt),
          gte(loanEntries.occurredAt, fromIso),
          lt(loanEntries.occurredAt, toIso),
        ),
      )
      .groupBy(loanDay)
      .all(),
  );
  const invDay = sql<string>`substr(${investmentEntries.occurredAt}, 1, 10)`;
  add(
    r
      .select({ day: invDay, net: investEffectSql })
      .from(investmentEntries)
      .innerJoin(
        investments,
        eq(investments.id, investmentEntries.investmentId),
      )
      .where(
        and(
          isNull(investmentEntries.deletedAt),
          isNull(investments.deletedAt),
          gte(investmentEntries.occurredAt, fromIso),
          lt(investmentEntries.occurredAt, toIso),
        ),
      )
      .groupBy(invDay)
      .all(),
  );
  return out;
}

export function createInvestmentService(db: JarsDb, ctx: ServiceContext) {
  const today = (): string => toVnIso(ctx.now()).slice(0, 10);

  const detail = (r: Reader, id: string): InvestmentDetail => {
    const inv = liveInvestment(r, id);
    const entries = liveEntries(r, id);
    const prices =
      livePricesByKey(r, inv).get(priceKey(inv.provider, inv.product)) ?? [];
    return {
      ...buildView(inv, entries, prices, ctx.now(), today()),
      entries,
    };
  };

  const liveEntry = (r: Reader, entryId: string): InvestmentEntry => {
    const row = r
      .select()
      .from(investmentEntries)
      .where(
        and(
          eq(investmentEntries.id, entryId),
          isNull(investmentEntries.deletedAt),
        ),
      )
      .get();
    if (!row) {
      throw new JarsError("NOT_FOUND", `Investment entry ${entryId} not found`);
    }
    liveInvestment(r, row.investmentId);
    return row;
  };

  const assertNoTwin = (
    r: Reader,
    inv: Pick<Investment, "id" | "asset" | "product" | "provider">,
  ): void => {
    const twin = r
      .select({ id: investments.id })
      .from(investments)
      .where(
        and(
          isNull(investments.deletedAt),
          eq(investments.asset, inv.asset),
          eq(investments.product, inv.product),
          eq(investments.provider, inv.provider),
        ),
      )
      .all()
      .find((x) => x.id !== inv.id);
    if (twin !== undefined) {
      throw new JarsError(
        "VALIDATION",
        `Đã có vị thế ${defaultInvestmentName(inv.product, inv.provider)}`,
        { details: { investmentId: twin.id } },
      );
    }
  };

  const list = (): InvestmentView[] => {
    const now = ctx.now();
    const t = today();
    const rows = db
      .select()
      .from(investments)
      .where(isNull(investments.deletedAt))
      .orderBy(asc(investments.sortOrder), asc(investments.id))
      .all();
    if (rows.length === 0) return [];
    const byInv = new Map<string, InvestmentEntry[]>();
    for (const e of db
      .select()
      .from(investmentEntries)
      .where(isNull(investmentEntries.deletedAt))
      .orderBy(
        desc(investmentEntries.occurredAt),
        desc(investmentEntries.updatedAt),
        desc(investmentEntries.id),
      )
      .all()) {
      const l = byInv.get(e.investmentId);
      if (l) l.push(e);
      else byInv.set(e.investmentId, [e]);
    }
    const prices = livePricesByKey(db);
    return rows.map((inv) =>
      buildView(
        inv,
        byInv.get(inv.id) ?? [],
        prices.get(priceKey(inv.provider, inv.product)) ?? [],
        now,
        t,
      ),
    );
  };

  return {
    /** Live positions by sort_order, evaluated now. */
    list,

    get(id: string): InvestmentDetail {
      return detail(db, id);
    },

    create(input: unknown): InvestmentDetail {
      const data = parseOrThrow(investmentInputSchema, input);
      return runTx(db, (tx) => {
        assertNoTwin(tx, { id: "", ...data });
        let sortOrder = data.sortOrder;
        if (sortOrder === undefined) {
          const last = tx
            .select({ m: max(investments.sortOrder) })
            .from(investments)
            .where(isNull(investments.deletedAt))
            .get();
          sortOrder = (last?.m ?? -1) + 1;
        }
        const row = tx
          .insert(investments)
          .values({
            id: ctx.newId(),
            asset: data.asset,
            product: data.product,
            provider: data.provider,
            name:
              data.name ?? defaultInvestmentName(data.product, data.provider),
            note: data.note,
            sortOrder,
            updatedAt: ctx.now(),
            deletedAt: null,
            origin: ctx.origin,
          })
          .returning()
          .get();
        return detail(tx, row.id);
      });
    },

    update(id: string, patch: unknown): Investment {
      const data = parseOrThrow(investmentPatchSchema, patch);
      return runTx(db, (tx) => {
        liveInvestment(tx, id);
        const set: Partial<typeof investments.$inferInsert> = {
          updatedAt: ctx.now(),
          origin: ctx.origin,
        };
        if (data.name !== undefined) set.name = data.name;
        if (data.note !== undefined) set.note = data.note;
        if (data.sortOrder !== undefined) set.sortOrder = data.sortOrder;
        return tx
          .update(investments)
          .set(set)
          .where(eq(investments.id, id))
          .returning()
          .get();
      });
    },

    /** Soft-deletes the position and its live entries with the same `deleted_at`. */
    softDelete(id: string): void {
      runTx(db, (tx) => {
        liveInvestment(tx, id);
        // Strictly after every entry deleted on its own earlier, so `restore`
        // (match on equal deleted_at) never revives those.
        const earlier = tx
          .select({ deletedAt: investmentEntries.deletedAt })
          .from(investmentEntries)
          .where(
            and(
              eq(investmentEntries.investmentId, id),
              isNotNull(investmentEntries.deletedAt),
            ),
          )
          .all()
          .flatMap((r) => (r.deletedAt === null ? [] : [r.deletedAt]));
        const now = bumpedTimestamp(ctx.now(), earlier);
        tx.update(investments)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(investments.id, id))
          .run();
        tx.update(investmentEntries)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(
            and(
              eq(investmentEntries.investmentId, id),
              isNull(investmentEntries.deletedAt),
            ),
          )
          .run();
      });
    },

    /**
     * Restores the position and ONLY the entries whose `deleted_at` equals
     * its own. Already live: returned as is. Another live position of the
     * same product + shop → VALIDATION.
     */
    restore(id: string): InvestmentDetail {
      return runTx(db, (tx) => {
        const row = tx
          .select()
          .from(investments)
          .where(eq(investments.id, id))
          .get();
        if (!row)
          throw new JarsError("NOT_FOUND", `Investment ${id} not found`);
        if (row.deletedAt === null) return detail(tx, id);
        assertNoTwin(tx, row);
        const now = ctx.now();
        tx.update(investmentEntries)
          .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
          .where(
            and(
              eq(investmentEntries.investmentId, id),
              eq(investmentEntries.deletedAt, row.deletedAt),
            ),
          )
          .run();
        tx.update(investments)
          .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
          .where(eq(investments.id, id))
          .run();
        return detail(tx, id);
      });
    },

    addEntry(investmentId: string, input: unknown): InvestmentDetail {
      const data = parseOrThrow(investmentEntryInputSchema, input);
      const occurredAt = normalizeVnInstant(data.occurredAt, "occurredAt");
      return runTx(db, (tx) => {
        liveInvestment(tx, investmentId);
        tx.insert(investmentEntries)
          .values({
            id: ctx.newId(),
            investmentId,
            kind: data.kind,
            qtyMilli: data.qtyMilli,
            amount: data.amount,
            occurredAt,
            note: data.note,
            updatedAt: ctx.now(),
            deletedAt: null,
            origin: ctx.origin,
          })
          .run();
        assertNeverNegative(liveEntries(tx, investmentId));
        return detail(tx, investmentId);
      });
    },

    updateEntry(entryId: string, patch: unknown): InvestmentDetail {
      const data = parseOrThrow(investmentEntryPatchSchema, patch);
      return runTx(db, (tx) => {
        const entry = liveEntry(tx, entryId);
        const set: Partial<typeof investmentEntries.$inferInsert> = {
          updatedAt: ctx.now(),
          origin: ctx.origin,
        };
        if (data.qtyMilli !== undefined) set.qtyMilli = data.qtyMilli;
        if (data.amount !== undefined) set.amount = data.amount;
        if (data.occurredAt !== undefined) {
          set.occurredAt = normalizeVnInstant(data.occurredAt, "occurredAt");
        }
        if (data.note !== undefined) set.note = data.note;
        tx.update(investmentEntries)
          .set(set)
          .where(eq(investmentEntries.id, entryId))
          .run();
        assertNeverNegative(liveEntries(tx, entry.investmentId));
        return detail(tx, entry.investmentId);
      });
    },

    deleteEntry(entryId: string): InvestmentDetail {
      return runTx(db, (tx) => {
        const entry = liveEntry(tx, entryId);
        const now = ctx.now();
        tx.update(investmentEntries)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(investmentEntries.id, entryId))
          .run();
        assertNeverNegative(liveEntries(tx, entry.investmentId));
        return detail(tx, entry.investmentId);
      });
    },

    /** Undo of `deleteEntry`. Already live: unchanged. Position deleted → NOT_FOUND. */
    restoreEntry(entryId: string): InvestmentDetail {
      return runTx(db, (tx) => {
        const row = tx
          .select()
          .from(investmentEntries)
          .where(eq(investmentEntries.id, entryId))
          .get();
        if (!row) {
          throw new JarsError(
            "NOT_FOUND",
            `Investment entry ${entryId} not found`,
          );
        }
        liveInvestment(tx, row.investmentId);
        if (row.deletedAt !== null) {
          tx.update(investmentEntries)
            .set({ deletedAt: null, updatedAt: ctx.now(), origin: ctx.origin })
            .where(eq(investmentEntries.id, entryId))
            .run();
          assertNeverNegative(liveEntries(tx, row.investmentId));
        }
        return detail(tx, row.investmentId);
      });
    },

    /** Entries of `YYYY-MM` (live, of live positions), newest first. */
    listEntries(month: string): InvestmentEntryListItem[] {
      const m = parseOrThrow(monthSchema, month);
      const { start, end } = monthRange(m);
      return db
        .select({
          entry: investmentEntries,
          name: investments.name,
          product: investments.product,
          provider: investments.provider,
        })
        .from(investmentEntries)
        .innerJoin(
          investments,
          eq(investments.id, investmentEntries.investmentId),
        )
        .where(
          and(
            isNull(investmentEntries.deletedAt),
            isNull(investments.deletedAt),
            gte(investmentEntries.occurredAt, start),
            lt(investmentEntries.occurredAt, end),
          ),
        )
        .orderBy(
          desc(investmentEntries.occurredAt),
          desc(investmentEntries.updatedAt),
          desc(investmentEntries.id),
        )
        .all()
        .map(({ entry, name, product, provider }) => ({
          ...entry,
          investment: { name, product, provider },
          balanceEffect: investmentEntryEffect(entry.kind, entry.amount),
        }));
    },

    /** `MonthSummary.investNet`: Σ sell − Σ buy of the month's entries. */
    monthNet(month: string): number {
      const m = parseOrThrow(monthSchema, month);
      const { start, end } = monthRange(m);
      const row = db
        .select({ net: investEffectSql })
        .from(investmentEntries)
        .innerJoin(
          investments,
          eq(investments.id, investmentEntries.investmentId),
        )
        .where(
          and(
            isNull(investmentEntries.deletedAt),
            isNull(investments.deletedAt),
            gte(investmentEntries.occurredAt, start),
            lt(investmentEntries.occurredAt, end),
          ),
        )
        .get();
      return Number(row?.net ?? 0);
    },

    /** Live price rows, oldest day first (then provider, product). */
    listPrices(q?: unknown): AssetPrice[] {
      const data = parseOrThrow(assetPriceQuerySchema, q ?? {});
      const conds: SQL[] = [isNull(assetPrices.deletedAt)];
      if (data.provider !== undefined)
        conds.push(eq(assetPrices.provider, data.provider));
      if (data.product !== undefined)
        conds.push(eq(assetPrices.product, data.product));
      if (data.from !== undefined) conds.push(gte(assetPrices.date, data.from));
      if (data.to !== undefined) conds.push(lte(assetPrices.date, data.to));
      return db
        .select()
        .from(assetPrices)
        .where(and(...conds))
        .orderBy(
          asc(assetPrices.date),
          asc(assetPrices.provider),
          asc(assetPrices.product),
        )
        .all();
    },

    /**
     * Writes the end-of-day price row of (provider, product, date), id =
     * `assetPriceId(...)`. Within the day a newer fetch overwrites it; an
     * OLDER `fetchedAt` than the stored one is ignored, and an identical
     * one writes nothing (no sync churn). Returns the stored row.
     */
    upsertPrice(input: unknown): AssetPrice {
      const data = parseOrThrow(assetPriceInputSchema, input);
      const id = assetPriceId(data.provider, data.product, data.date);
      return runTx(db, (tx) => {
        const existing = tx
          .select()
          .from(assetPrices)
          .where(eq(assetPrices.id, id))
          .get();
        if (existing === undefined) {
          return tx
            .insert(assetPrices)
            .values({
              id,
              provider: data.provider,
              product: data.product,
              date: data.date,
              buy: data.buy,
              sell: data.sell,
              fetchedAt: data.fetchedAt,
              updatedAt: ctx.now(),
              deletedAt: null,
              origin: ctx.origin,
            })
            .returning()
            .get();
        }
        if (existing.deletedAt === null) {
          if (compareInstants(data.fetchedAt, existing.fetchedAt) < 0) {
            return existing;
          }
          if (
            existing.buy === data.buy &&
            existing.sell === data.sell &&
            sameInstant(existing.fetchedAt, data.fetchedAt)
          ) {
            return existing;
          }
        }
        const now = bumpedTimestamp(ctx.now(), [existing.updatedAt]);
        return tx
          .update(assetPrices)
          .set({
            buy: data.buy,
            sell: data.sell,
            fetchedAt: data.fetchedAt,
            deletedAt: null,
            updatedAt: now,
            origin: ctx.origin,
          })
          .where(eq(assetPrices.id, id))
          .returning()
          .get();
      });
    },

    /** Tab Đầu tư header + table (PRD-06 §6). */
    overview(): InvestmentOverview {
      const positions = list();
      const cash = createCheckpointService(db, ctx).balance().balance;
      let investValue = 0;
      let goldValue = 0;
      let silverValue = 0;
      let cost = 0;
      let realizedPnl = 0;
      let unrealizedPnl: number | null = null;
      let todayChange: number | null = null;
      for (const p of positions) {
        investValue += p.value;
        if (p.asset === "gold") goldValue += p.value;
        else silverValue += p.value;
        cost += p.cost;
        realizedPnl += p.realizedPnl;
        if (p.unrealizedPnl !== null) {
          unrealizedPnl = (unrealizedPnl ?? 0) + p.unrealizedPnl;
        }
        if (p.todayChange !== null) {
          todayChange = (todayChange ?? 0) + p.todayChange;
        }
      }
      return {
        today: today(),
        cash,
        investValue,
        goldValue,
        silverValue,
        cost,
        unrealizedPnl,
        realizedPnl,
        totalAssets: cash === null ? null : cash + investValue,
        todayChange,
        positions,
      };
    },

    /**
     * "Tổng tài sản" per day over `range` ending today (PRD-06 §6): cash at
     * the end of the day + Σ held that day × that shop's buy price of the
     * day (latest on or before it; at cost before the first price).
     * `all` starts at the first checkpoint or entry, whichever is earlier.
     */
    series(rangeInput: unknown): InvestmentSeries {
      const range: InvestmentSeriesRange = parseOrThrow(
        investmentSeriesRangeSchema,
        rangeInput,
      );
      const to = today();
      let from: string;
      if (range === "all") {
        const firstCp = db
          .select({ at: min(balanceCheckpoints.at) })
          .from(balanceCheckpoints)
          .where(isNull(balanceCheckpoints.deletedAt))
          .get()?.at;
        const firstEntry = db
          .select({ at: min(investmentEntries.occurredAt) })
          .from(investmentEntries)
          .innerJoin(
            investments,
            eq(investments.id, investmentEntries.investmentId),
          )
          .where(
            and(
              isNull(investmentEntries.deletedAt),
              isNull(investments.deletedAt),
            ),
          )
          .get()?.at;
        from = to;
        for (const at of [firstCp, firstEntry]) {
          if (at !== null && at !== undefined) {
            const d = toVnIso(at).slice(0, 10);
            if (d < from) from = d;
          }
        }
      } else {
        from = shiftMonths(to, range === "1m" ? -1 : range === "3m" ? -3 : -12);
      }
      const days = daysBetweenInclusive(from, to);

      const cps = db
        .select()
        .from(balanceCheckpoints)
        .where(isNull(balanceCheckpoints.deletedAt))
        .orderBy(asc(balanceCheckpoints.at), asc(balanceCheckpoints.id))
        .all();
      const cash = dailyClosingBalances(
        cps,
        createTxAggregate(db),
        days,
        dailyNetMap(
          db,
          `${from}T00:00:00+07:00`,
          `${addDays(to, 1)}T00:00:00+07:00`,
        ),
      );

      const invRows = db
        .select()
        .from(investments)
        .where(isNull(investments.deletedAt))
        .all();
      const entriesByInv = new Map<string, InvestmentEntry[]>();
      for (const e of db
        .select()
        .from(investmentEntries)
        .where(isNull(investmentEntries.deletedAt))
        .all()) {
        const l = entriesByInv.get(e.investmentId);
        if (l) l.push(e);
        else entriesByInv.set(e.investmentId, [e]);
      }
      const prices = livePricesByKey(db);
      const seriesPositions = (asset: "gold" | "silver") =>
        invRows
          .filter((inv) => inv.asset === asset)
          .map((inv) => ({
            asset: inv.asset,
            entries: entriesByInv.get(inv.id) ?? [],
            prices: prices.get(priceKey(inv.provider, inv.product)) ?? [],
          }));
      const gold = investValueSeries(seriesPositions("gold"), days);
      const silver = investValueSeries(seriesPositions("silver"), days);

      return {
        range,
        from,
        to,
        points: days.map((date, i) => {
          const c = cash[i] ?? null;
          const goldValue = gold[i] ?? 0;
          const silverValue = silver[i] ?? 0;
          const v = goldValue + silverValue;
          return {
            date,
            cash: c,
            invest: v,
            goldValue,
            silverValue,
            total: c === null ? null : c + v,
          };
        }),
      };
    },
  };
}

export type InvestmentService = ReturnType<typeof createInvestmentService>;
