import type {
  AssetPriceQuery,
  BudgetSuggestQuery,
  InvestmentSeriesRange,
  PreviewAllocationQuery,
} from "@jars/core";
import type { QueryClient } from "@tanstack/react-query";

/** Balance at `at` (ISO), or now. Own family (PRD-02 §2, ADR 17). */
export const balanceKey = (at: string | null) =>
  ["balance", at ?? "now"] as const;

/** Checkpoints of `YYYY-MM`, or all. */
export const checkpointsKey = (month: string | null) =>
  ["checkpoints", month ?? "all"] as const;

/** Search results for a normalized query key (PRD-03 §5). */
export const searchKey = (key: string) => ["search", key] as const;

/** Budgets list evaluated at `anchor` (`YYYY-MM-DD`), or today (PRD-04). */
export const budgetsKey = (anchor: string | null) =>
  ["budgets", "list", anchor ?? "today"] as const;

/** Single budget detail evaluated at `anchor` (`YYYY-MM-DD`), or today (PRD-04). */
export const budgetKey = (id: string, anchor: string | null) =>
  ["budgets", "detail", id, anchor ?? "today"] as const;

/** Budget suggestion for period + scope + sorted unique categoryIds. */
export const budgetSuggestionKey = (q: BudgetSuggestQuery) =>
  [
    "budget-suggestion",
    q.period,
    q.scope,
    [...new Set(q.categoryIds ?? [])].sort().join(","),
  ] as const;

/** Unbudgeted spend of anchor's month, or today's month. */
export const unbudgetedKey = (anchor: string | null) =>
  ["unbudgeted", anchor ?? "today"] as const;

/** Live loans list (PRD-05). */
export const loansKey = ["loans", "list"] as const;

/** Single loan detail (PRD-05). */
export const loanKey = (id: string) => ["loans", "detail", id] as const;

/** Loan entries of `YYYY-MM` for the month timeline (PRD-05). */
export const loanEntriesKey = (month: string) =>
  ["loan-entries", month] as const;

/** Expense transactions that look like loans (PRD-05 §4). */
export const loanCandidatesKey = ["loan-candidates"] as const;

/** Jars overview of `YYYY-MM`, or current month (PRD-04 v2). */
export const jarsKey = (month: string | null) =>
  ["jars", "overview", month ?? "current"] as const;

/** Single jar detail of `YYYY-MM`, or current month (PRD-04 v2). */
export const jarKey = (id: string, month: string | null) =>
  ["jars", "detail", id, month ?? "current"] as const;

/** Live income rules list (PRD-04 v2). */
export const incomeRulesKey = ["income-rules"] as const;

/** Allocation preview for an existing income or draft amount + category. */
export const allocationPreviewKey = (q: PreviewAllocationQuery) =>
  "txId" in q
    ? (["allocation-preview", "tx", q.txId] as const)
    : (["allocation-preview", "draft", q.categoryId, q.amount] as const);

/** Unallocated income transactions waiting for "Chia" (PRD-04 v2). */
export const unallocatedIncomeKey = ["unallocated-income"] as const;

/** Fixed monthly bills of one jar or all spend jars (PRD-07). */
export const jarBillsKey = (jarId: string | null) =>
  ["jar-bills", jarId ?? "all"] as const;

/** Candidate expense transactions for a bill in `YYYY-MM` (PRD-07 §3.5). */
export const billCandidatesKey = (billId: string, month: string) =>
  ["bill-candidates", billId, month] as const;

/** Suggested bill right after saving an expense transaction (PRD-07 §3.5 #1). */
export const billSuggestionKey = (txId: string) =>
  ["bill-suggestion", txId] as const;

/** Existing paid bill mark for a transaction. */
export const transactionBillMarkKey = (txId: string) =>
  ["tx-bill-mark", txId] as const;

/** Live positions (PRD-06). */
export const investmentsKey = ["investments", "list"] as const;

/** Single position with its entries (PRD-06). */
export const investmentKey = (id: string) =>
  ["investments", "detail", id] as const;

/** Investment entries of `YYYY-MM` (PRD-06). */
export const investmentEntriesKey = (month: string) =>
  ["investment-entries", month] as const;

/** Đầu tư tab header + table (PRD-06 §6). */
export const investmentOverviewKey = ["investment-overview"] as const;

/** "Tổng tài sản" chart of a range (PRD-06 §6). */
export const investmentSeriesKey = (range: InvestmentSeriesRange) =>
  ["investment-series", range] as const;

/** Price rows for a filter (PRD-06 §5). */
export const assetPricesKey = (q: AssetPriceQuery | undefined) =>
  [
    "asset-prices",
    q?.provider ?? "all",
    q?.product ?? "all",
    q?.from ?? "",
    q?.to ?? "",
  ] as const;

export const BUDGET_QUERY_FAMILIES = [["budgets"], ["unbudgeted"]] as const;

export const LOAN_QUERY_FAMILIES = [
  ["loans"],
  ["loan-entries"],
  ["month"],
  ["balance"],
  ["checkpoints"],
  ["jars"],
  // cash balance is part of "Tổng tài sản" (PRD-06 §4)
  ["investment-overview"],
  ["investment-series"],
] as const;

/** What an investment write changes: positions, cash balance, Tăng trưởng. */
export const INVESTMENT_QUERY_FAMILIES = [
  ["investments"],
  ["investment-entries"],
  ["investment-overview"],
  ["investment-series"],
  ["month"],
  ["balance"],
  ["checkpoints"],
  ["jars"],
] as const;

export const JAR_QUERY_FAMILIES = [
  ["jars"],
  ["jar-bills"],
  ["bill-candidates"],
  ["bill-suggestion"],
  ["tx-bill-mark"],
  ["income-rules"],
  ["allocation-preview"],
  ["unallocated-income"],
  ["month"],
  ["balance"],
  ["categories"],
  ["stats"],
] as const;

/**
 * Every query family a data write can change. Any transaction / category /
 * checkpoint / loan-conversion write or a sync pull changes totals, balances,
 * budgets, jars, and loan candidates, so all of them are invalidated together.
 */
export const DATA_QUERY_FAMILIES = [
  ["month"],
  ["categories"],
  ["stats"],
  ["balance"],
  ["checkpoints"],
  ["search"],
  ["budgets"],
  ["unbudgeted"],
  ["budget-suggestion"],
  ["loans"],
  ["loan-entries"],
  ["loan-candidates"],
  ["jars"],
  ["jar-bills"],
  ["bill-candidates"],
  ["bill-suggestion"],
  ["tx-bill-mark"],
  ["income-rules"],
  ["allocation-preview"],
  ["unallocated-income"],
  ["investments"],
  ["investment-entries"],
  ["investment-overview"],
  ["investment-series"],
  ["asset-prices"],
] as const;

function invalidateFamilies(
  qc: Pick<QueryClient, "invalidateQueries">,
  families: readonly (readonly string[])[],
): Promise<void> {
  return Promise.all(
    families.map((queryKey) =>
      qc.invalidateQueries({ queryKey: [...queryKey] }),
    ),
  ).then(() => undefined);
}

export function invalidateDataQueries(
  qc: Pick<QueryClient, "invalidateQueries">,
): Promise<void> {
  return invalidateFamilies(qc, DATA_QUERY_FAMILIES);
}

export function invalidateBudgetQueries(
  qc: Pick<QueryClient, "invalidateQueries">,
): Promise<void> {
  return invalidateFamilies(qc, BUDGET_QUERY_FAMILIES);
}

export function invalidateLoanQueries(
  qc: Pick<QueryClient, "invalidateQueries">,
): Promise<void> {
  return invalidateFamilies(qc, LOAN_QUERY_FAMILIES);
}

export function invalidateInvestmentQueries(
  qc: Pick<QueryClient, "invalidateQueries">,
): Promise<void> {
  return invalidateFamilies(qc, INVESTMENT_QUERY_FAMILIES);
}

export function invalidateJarQueries(
  qc: Pick<QueryClient, "invalidateQueries">,
): Promise<void> {
  return invalidateFamilies(qc, JAR_QUERY_FAMILIES);
}
