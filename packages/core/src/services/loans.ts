import { categories, loanEntries, loans, transactions } from "@jars/db";
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
} from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../db";
import { categoryNameKey } from "../domain/category-name";
import { JarsError } from "../domain/errors";
import {
  loanConversionInputSchema,
  loanEntryInputSchema,
  loanEntryPatchSchema,
  loanInputSchema,
  loanPatchSchema,
  loanSettleSchema,
  monthSchema,
  uuidSchema,
} from "../domain/schemas";
import type {
  Loan,
  LoanConversionResult,
  LoanDetail,
  LoanEntry,
  LoanEntryListItem,
  LoanLikeTransaction,
  LoanView,
} from "../domain/types";
import { loanEntryNetBetween } from "../loans/balance-sql";
import { looksLikeLoanNote, parseLoanNote } from "../loans/detect";
import { loanEntryEffect, loanStatus, loanTotals } from "../loans/effect";
import { formatVnd } from "../money";
import { bumpedTimestamp, compareInstants } from "../sync/instant";
import { monthRange, toVnIso } from "../time";
import {
  normalizeVnInstant,
  parseOrThrow,
  type ServiceContext,
} from "./context";

type Reader = JarsDb | JarsTx;

function liveLoan(db: Reader, id: string): Loan {
  const row = db
    .select()
    .from(loans)
    .where(and(eq(loans.id, id), isNull(loans.deletedAt)))
    .get();
  if (!row) throw new JarsError("NOT_FOUND", `Loan ${id} not found`);
  return row;
}

function liveEntries(db: Reader, loanId: string): LoanEntry[] {
  return db
    .select()
    .from(loanEntries)
    .where(and(eq(loanEntries.loanId, loanId), isNull(loanEntries.deletedAt)))
    .orderBy(desc(loanEntries.occurredAt), desc(loanEntries.updatedAt))
    .all();
}

function overpaidError(outstanding: number): JarsError {
  return new JarsError(
    "VALIDATION",
    `Còn nợ chỉ ${formatVnd(Math.max(0, outstanding))}`,
  );
}

function buildView(
  loan: Loan,
  entries: readonly LoanEntry[],
  today: string,
): LoanView {
  const t = loanTotals(entries);
  const { status, daysToDue } = loanStatus(t.outstanding, loan.dueDate, today);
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
    ...loan,
    principal: t.principal,
    repaid: t.repaid,
    forgiven: t.forgiven,
    outstanding: t.outstanding,
    status,
    daysToDue,
    firstAt,
    lastAt,
    entryCount: entries.length,
  };
}

/** Open first (due date asc, no date last, then latest entry), settled last. */
function compareViews(a: LoanView, b: LoanView): number {
  const aSettled = a.status === "settled";
  const bSettled = b.status === "settled";
  if (aSettled !== bSettled) return aSettled ? 1 : -1;
  if (!aSettled && a.dueDate !== b.dueDate) {
    if (a.dueDate === null) return 1;
    if (b.dueDate === null) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  if (a.lastAt !== b.lastAt) {
    if (a.lastAt === null) return 1;
    if (b.lastAt === null) return -1;
    const byLast = compareInstants(b.lastAt, a.lastAt);
    if (byLast !== 0) return byLast;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function createLoanService(db: JarsDb, ctx: ServiceContext) {
  const today = (): string => toVnIso(ctx.now()).slice(0, 10);

  const detail = (r: Reader, id: string): LoanDetail => {
    const loan = liveLoan(r, id);
    const entries = liveEntries(r, id);
    return { ...buildView(loan, entries, today()), entries };
  };

  const insertEntry = (
    tx: JarsTx,
    loanId: string,
    e: {
      kind: LoanEntry["kind"];
      amount: number;
      occurredAt: string;
      note: string | null;
    },
  ): LoanEntry =>
    tx
      .insert(loanEntries)
      .values({
        id: ctx.newId(),
        loanId,
        kind: e.kind,
        amount: e.amount,
        occurredAt: e.occurredAt,
        note: e.note,
        updatedAt: ctx.now(),
        deletedAt: null,
        origin: ctx.origin,
      })
      .returning()
      .get();

  const liveEntry = (r: Reader, entryId: string): LoanEntry => {
    const row = r
      .select()
      .from(loanEntries)
      .where(and(eq(loanEntries.id, entryId), isNull(loanEntries.deletedAt)))
      .get();
    if (!row) {
      throw new JarsError("NOT_FOUND", `Loan entry ${entryId} not found`);
    }
    liveLoan(r, row.loanId);
    return row;
  };

  return {
    /** Live loans: open first (due date, then latest entry), settled last. */
    list(): LoanView[] {
      const t = today();
      const rows = db.select().from(loans).where(isNull(loans.deletedAt)).all();
      if (rows.length === 0) return [];
      const entries = db
        .select()
        .from(loanEntries)
        .where(isNull(loanEntries.deletedAt))
        .all();
      const byLoan = new Map<string, LoanEntry[]>();
      for (const e of entries) {
        const list = byLoan.get(e.loanId);
        if (list) list.push(e);
        else byLoan.set(e.loanId, [e]);
      }
      return rows
        .map((l) => buildView(l, byLoan.get(l.id) ?? [], t))
        .sort(compareViews);
    },

    get(id: string): LoanDetail {
      return detail(db, id);
    },

    create(input: unknown): LoanDetail {
      const data = parseOrThrow(loanInputSchema, input);
      const occurredAt = normalizeVnInstant(data.occurredAt, "occurredAt");
      return runTx(db, (tx) => {
        const loan = tx
          .insert(loans)
          .values({
            id: ctx.newId(),
            direction: data.direction,
            person: data.person,
            note: data.note,
            dueDate: data.dueDate,
            updatedAt: ctx.now(),
            deletedAt: null,
            origin: ctx.origin,
          })
          .returning()
          .get();
        insertEntry(tx, loan.id, {
          kind: "principal",
          amount: data.amount,
          occurredAt,
          note: null,
        });
        return detail(tx, loan.id);
      });
    },

    update(id: string, patch: unknown): Loan {
      const data = parseOrThrow(loanPatchSchema, patch);
      return runTx(db, (tx) => {
        liveLoan(tx, id);
        const set: Partial<typeof loans.$inferInsert> = {
          updatedAt: ctx.now(),
          origin: ctx.origin,
        };
        if (data.person !== undefined) set.person = data.person;
        if (data.dueDate !== undefined) set.dueDate = data.dueDate;
        if (data.note !== undefined) set.note = data.note;
        return tx
          .update(loans)
          .set(set)
          .where(eq(loans.id, id))
          .returning()
          .get();
      });
    },

    /** Soft-deletes the loan and its live entries with the same `deleted_at`. */
    softDelete(id: string): void {
      runTx(db, (tx) => {
        liveLoan(tx, id);
        // Strictly after every entry deleted on its own earlier, so `restore`
        // (match on equal deleted_at) never revives those, even when both
        // deletes fall in the same millisecond.
        const earlier = tx
          .select({ deletedAt: loanEntries.deletedAt })
          .from(loanEntries)
          .where(
            and(eq(loanEntries.loanId, id), isNotNull(loanEntries.deletedAt)),
          )
          .all()
          .flatMap((r) => (r.deletedAt === null ? [] : [r.deletedAt]));
        const now = bumpedTimestamp(ctx.now(), earlier);
        tx.update(loans)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(loans.id, id))
          .run();
        tx.update(loanEntries)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(and(eq(loanEntries.loanId, id), isNull(loanEntries.deletedAt)))
          .run();
      });
    },

    /**
     * Restores the loan and ONLY the entries whose `deleted_at` equals the
     * loan's (entries deleted on their own earlier stay deleted, PRD-05 §6.1c).
     * Already live: returned as is.
     */
    restore(id: string): LoanDetail {
      return runTx(db, (tx) => {
        const row = tx.select().from(loans).where(eq(loans.id, id)).get();
        if (!row) throw new JarsError("NOT_FOUND", `Loan ${id} not found`);
        if (row.deletedAt === null) return detail(tx, id);
        const now = ctx.now();
        tx.update(loanEntries)
          .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
          .where(
            and(
              eq(loanEntries.loanId, id),
              eq(loanEntries.deletedAt, row.deletedAt),
            ),
          )
          .run();
        tx.update(loans)
          .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
          .where(eq(loans.id, id))
          .run();
        return detail(tx, id);
      });
    },

    addEntry(loanId: string, input: unknown): LoanDetail {
      const data = parseOrThrow(loanEntryInputSchema, input);
      const occurredAt = normalizeVnInstant(data.occurredAt, "occurredAt");
      return runTx(db, (tx) => {
        liveLoan(tx, loanId);
        const t = loanTotals(liveEntries(tx, loanId));
        if (data.kind === "repayment" && data.amount > t.rawOutstanding) {
          throw overpaidError(t.rawOutstanding);
        }
        insertEntry(tx, loanId, {
          kind: data.kind,
          amount: data.amount,
          occurredAt,
          note: data.note,
        });
        return detail(tx, loanId);
      });
    },

    updateEntry(entryId: string, patch: unknown): LoanDetail {
      const data = parseOrThrow(loanEntryPatchSchema, patch);
      return runTx(db, (tx) => {
        const entry = liveEntry(tx, entryId);
        const set: Partial<typeof loanEntries.$inferInsert> = {
          updatedAt: ctx.now(),
          origin: ctx.origin,
        };
        if (data.amount !== undefined) set.amount = data.amount;
        if (data.occurredAt !== undefined) {
          set.occurredAt = normalizeVnInstant(data.occurredAt, "occurredAt");
        }
        if (data.note !== undefined) set.note = data.note;
        tx.update(loanEntries)
          .set(set)
          .where(eq(loanEntries.id, entryId))
          .run();
        const t = loanTotals(liveEntries(tx, entry.loanId));
        if (t.rawOutstanding < 0) throw overpaidError(t.rawOutstanding);
        return detail(tx, entry.loanId);
      });
    },

    deleteEntry(entryId: string): LoanDetail {
      return runTx(db, (tx) => {
        const entry = liveEntry(tx, entryId);
        const now = ctx.now();
        tx.update(loanEntries)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(loanEntries.id, entryId))
          .run();
        const t = loanTotals(liveEntries(tx, entry.loanId));
        if (t.rawOutstanding < 0) throw overpaidError(t.rawOutstanding);
        return detail(tx, entry.loanId);
      });
    },

    settle(id: string, input: unknown): LoanDetail {
      const data = parseOrThrow(loanSettleSchema, input);
      const occurredAt = normalizeVnInstant(data.occurredAt, "occurredAt");
      return runTx(db, (tx) => {
        liveLoan(tx, id);
        const t = loanTotals(liveEntries(tx, id));
        if (t.rawOutstanding <= 0) {
          throw new JarsError("VALIDATION", "Khoản này đã hết nợ");
        }
        insertEntry(tx, id, {
          kind: data.mode === "paid" ? "repayment" : "forgive",
          amount: t.rawOutstanding,
          occurredAt,
          note: null,
        });
        return detail(tx, id);
      });
    },

    /** Entries of `YYYY-MM` (live, of live loans), newest first. */
    listEntries(month: string): LoanEntryListItem[] {
      const m = parseOrThrow(monthSchema, month);
      const { start, end } = monthRange(m);
      return db
        .select({
          entry: loanEntries,
          person: loans.person,
          direction: loans.direction,
        })
        .from(loanEntries)
        .innerJoin(loans, eq(loans.id, loanEntries.loanId))
        .where(
          and(
            isNull(loanEntries.deletedAt),
            isNull(loans.deletedAt),
            gte(loanEntries.occurredAt, start),
            lt(loanEntries.occurredAt, end),
          ),
        )
        .orderBy(desc(loanEntries.occurredAt), desc(loanEntries.updatedAt))
        .all()
        .map(({ entry, person, direction }) => ({
          ...entry,
          loan: { person, direction },
          balanceEffect: loanEntryEffect(direction, entry.kind, entry.amount),
        }));
    },

    /** `MonthSummary.loanNet`: Σ balance effect of the month's entries. */
    monthNet(month: string): number {
      const m = parseOrThrow(monthSchema, month);
      const { start, end } = monthRange(m);
      return loanEntryNetBetween(db, start, end);
    },

    /** Live expenses whose note mentions "mượn" / "cho vay" (PRD-05 §4), newest first. */
    findLoanLike(): LoanLikeTransaction[] {
      const rows = db
        .select({
          id: transactions.id,
          occurredAt: transactions.occurredAt,
          categoryId: transactions.categoryId,
          amount: transactions.amount,
          note: transactions.note,
          updatedAt: transactions.updatedAt,
          deletedAt: transactions.deletedAt,
          origin: transactions.origin,
          categoryName: categories.name,
          categoryType: categories.type,
          categoryIcon: categories.icon,
          categoryColor: categories.color,
        })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .where(
          and(isNull(transactions.deletedAt), eq(categories.type, "expense")),
        )
        .orderBy(desc(transactions.occurredAt), desc(transactions.updatedAt))
        .all();
      const out: LoanLikeTransaction[] = [];
      for (const r of rows) {
        if (!looksLikeLoanNote(r.note) || r.note === null) continue;
        const {
          categoryName,
          categoryType,
          categoryIcon,
          categoryColor,
          ...t
        } = r;
        const info = parseLoanNote(r.note, r.occurredAt);
        out.push({
          transaction: {
            ...t,
            category: {
              name: categoryName,
              type: categoryType,
              icon: categoryIcon,
              color: categoryColor,
            },
          },
          person: info.person,
          dueDate: info.dueDate,
        });
      }
      return out;
    },

    /**
     * One synchronous `runTx` (PRD-05 §4). Items run oldest first; each
     * expense is soft-deleted and becomes a `principal` of an open `lend`
     * loan of the same person (`categoryNameKey`), reused or created.
     * A loan created here takes the latest `dueDate` of its items; an
     * existing loan keeps its own (so undo restores it exactly).
     */
    convert(input: unknown): LoanConversionResult {
      const data = parseOrThrow(loanConversionInputSchema, input);
      const ids = data.items.map((i) => i.transactionId);
      if (new Set(ids).size !== ids.length) {
        throw new JarsError("VALIDATION", "Giao dịch bị chọn trùng");
      }
      return runTx(db, (tx) => {
        const txRows = tx
          .select({
            tx: transactions,
            type: categories.type,
          })
          .from(transactions)
          .innerJoin(categories, eq(categories.id, transactions.categoryId))
          .where(
            and(inArray(transactions.id, ids), isNull(transactions.deletedAt)),
          )
          .all();
        const byId = new Map(txRows.map((r) => [r.tx.id, r]));
        const items = data.items.map((item) => {
          const row = byId.get(item.transactionId);
          if (!row) {
            throw new JarsError(
              "NOT_FOUND",
              `Transaction ${item.transactionId} not found`,
            );
          }
          if (row.type !== "expense") {
            throw new JarsError(
              "VALIDATION",
              "Chỉ chuyển được giao dịch Chi sang cho mượn",
            );
          }
          return { item, tx: row.tx };
        });
        items.sort(
          (a, b) =>
            compareInstants(a.tx.occurredAt, b.tx.occurredAt) ||
            (a.tx.id < b.tx.id ? -1 : 1),
        );

        const created = new Set<string>();
        const result: LoanConversionResult = {
          transactionIds: [],
          entryIds: [],
          createdLoanIds: [],
        };
        for (const { item, tx: t } of items) {
          const key = categoryNameKey(item.person);
          const open = tx
            .select()
            .from(loans)
            .where(and(eq(loans.direction, "lend"), isNull(loans.deletedAt)))
            .all()
            .filter((l) => categoryNameKey(l.person) === key)
            .find((l) => loanTotals(liveEntries(tx, l.id)).rawOutstanding > 0);
          let loan: Loan;
          if (open) {
            loan = open;
            if (
              created.has(open.id) &&
              item.dueDate !== null &&
              (open.dueDate === null || item.dueDate > open.dueDate)
            ) {
              loan = tx
                .update(loans)
                .set({
                  dueDate: item.dueDate,
                  updatedAt: ctx.now(),
                  origin: ctx.origin,
                })
                .where(eq(loans.id, open.id))
                .returning()
                .get();
            }
          } else {
            loan = tx
              .insert(loans)
              .values({
                id: ctx.newId(),
                direction: "lend",
                person: item.person,
                note: null,
                dueDate: item.dueDate,
                updatedAt: ctx.now(),
                deletedAt: null,
                origin: ctx.origin,
              })
              .returning()
              .get();
            created.add(loan.id);
            result.createdLoanIds.push(loan.id);
          }
          const entry = insertEntry(tx, loan.id, {
            kind: "principal",
            amount: t.amount,
            occurredAt: t.occurredAt,
            note: t.note,
          });
          tx.update(transactions)
            .set({
              deletedAt: ctx.now(),
              updatedAt: ctx.now(),
              origin: ctx.origin,
            })
            .where(eq(transactions.id, t.id))
            .run();
          result.transactionIds.push(t.id);
          result.entryIds.push(entry.id);
        }
        return result;
      });
    },

    /**
     * Reverses `convert`: restores the expenses, soft-deletes the entries
     * and the loans it created (with all their entries). Removing a
     * `principal` from a reused loan that would leave it overpaid →
     * VALIDATION (everything rolls back).
     */
    undoConversion(result: LoanConversionResult): void {
      const txIds = result.transactionIds.map((id) =>
        parseOrThrow(uuidSchema, id),
      );
      const entryIds = result.entryIds.map((id) =>
        parseOrThrow(uuidSchema, id),
      );
      const createdIds = new Set(
        result.createdLoanIds.map((id) => parseOrThrow(uuidSchema, id)),
      );
      runTx(db, (tx) => {
        const now = ctx.now();
        const stamp = { deletedAt: now, updatedAt: now, origin: ctx.origin };
        const entries = entryIds.length
          ? tx
              .select()
              .from(loanEntries)
              .where(inArray(loanEntries.id, entryIds))
              .all()
          : [];
        if (entries.length > 0) {
          tx.update(loanEntries)
            .set(stamp)
            .where(
              and(
                inArray(loanEntries.id, entryIds),
                isNull(loanEntries.deletedAt),
              ),
            )
            .run();
        }
        for (const loanId of new Set(entries.map((e) => e.loanId))) {
          if (createdIds.has(loanId)) continue;
          const t = loanTotals(liveEntries(tx, loanId));
          if (t.rawOutstanding < 0) throw overpaidError(t.rawOutstanding);
        }
        for (const loanId of createdIds) {
          const row = tx.select().from(loans).where(eq(loans.id, loanId)).get();
          if (!row || row.deletedAt !== null) continue;
          tx.update(loans).set(stamp).where(eq(loans.id, loanId)).run();
          tx.update(loanEntries)
            .set(stamp)
            .where(
              and(
                eq(loanEntries.loanId, loanId),
                isNull(loanEntries.deletedAt),
              ),
            )
            .run();
        }
        if (txIds.length > 0) {
          tx.update(transactions)
            .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
            .where(
              and(
                inArray(transactions.id, txIds),
                isNotNull(transactions.deletedAt),
              ),
            )
            .run();
        }
      });
    },
  };
}

export type LoanService = ReturnType<typeof createLoanService>;
