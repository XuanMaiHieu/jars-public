/**
 * Pure loan rules (PRD-05 §2, ADR 19). No DB, no clock.
 */
import type { LoanDirection, LoanEntryKind, LoanStatus } from "../domain/types";

/**
 * Balance effect of one entry (PRD-05 §2): lend+principal −, lend+repayment +,
 * borrow+principal +, borrow+repayment −, forgive 0.
 */
export function loanEntryEffect(
  direction: LoanDirection,
  kind: LoanEntryKind,
  amount: number,
): number {
  if (kind === "forgive") return 0;
  const moneyOut = (direction === "lend") === (kind === "principal");
  return moneyOut ? -amount : amount;
}

export interface EntryAmount {
  kind: LoanEntryKind;
  amount: number;
}

export interface LoanTotals {
  principal: number;
  repaid: number;
  forgiven: number;
  /** principal − repaid − forgiven, NOT clamped (may be negative after a sync). */
  rawOutstanding: number;
  /** `rawOutstanding` clamped to ≥ 0 for display. */
  outstanding: number;
}

export function loanTotals(entries: readonly EntryAmount[]): LoanTotals {
  let principal = 0;
  let repaid = 0;
  let forgiven = 0;
  for (const e of entries) {
    if (e.kind === "principal") principal += e.amount;
    else if (e.kind === "repayment") repaid += e.amount;
    else forgiven += e.amount;
  }
  const rawOutstanding = principal - repaid - forgiven;
  return {
    principal,
    repaid,
    forgiven,
    rawOutstanding,
    outstanding: Math.max(0, rawOutstanding),
  };
}

const DAY_MS = 86_400_000;

/** Whole days from `today` to `dueDate` (both `YYYY-MM-DD`); negative = overdue. */
export function daysBetween(today: string, dueDate: string): number {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${dueDate}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

export const DUE_SOON_DAYS = 3;

/** `settled` (outstanding 0) → `overdue` (< 0 days) → `due_soon` (0..3 days) → `open`. */
export function loanStatus(
  outstanding: number,
  dueDate: string | null,
  today: string,
): { status: LoanStatus; daysToDue: number | null } {
  if (outstanding <= 0) return { status: "settled", daysToDue: null };
  if (dueDate === null) return { status: "open", daysToDue: null };
  const daysToDue = daysBetween(today, dueDate);
  if (daysToDue < 0) return { status: "overdue", daysToDue };
  if (daysToDue <= DUE_SOON_DAYS) return { status: "due_soon", daysToDue };
  return { status: "open", daysToDue };
}
