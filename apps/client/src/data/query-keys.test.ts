import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  allocationPreviewKey,
  assetPricesKey,
  BUDGET_QUERY_FAMILIES,
  balanceKey,
  budgetKey,
  budgetSuggestionKey,
  budgetsKey,
  checkpointsKey,
  DATA_QUERY_FAMILIES,
  INVESTMENT_QUERY_FAMILIES,
  incomeRulesKey,
  invalidateBudgetQueries,
  invalidateDataQueries,
  invalidateInvestmentQueries,
  invalidateJarQueries,
  invalidateLoanQueries,
  investmentEntriesKey,
  investmentKey,
  investmentOverviewKey,
  investmentSeriesKey,
  investmentsKey,
  JAR_QUERY_FAMILIES,
  jarKey,
  jarsKey,
  LOAN_QUERY_FAMILIES,
  loanCandidatesKey,
  loanEntriesKey,
  loanKey,
  loansKey,
  searchKey,
  unallocatedIncomeKey,
  unbudgetedKey,
} from "./query-keys";

describe("query keys", () => {
  it("own families, distinct per argument, no collisions", () => {
    expect(balanceKey(null)).toEqual(["balance", "now"]);
    expect(balanceKey("2026-11-30T00:00:00+07:00")).toEqual([
      "balance",
      "2026-11-30T00:00:00+07:00",
    ]);
    expect(checkpointsKey("2026-11")).toEqual(["checkpoints", "2026-11"]);
    expect(checkpointsKey(null)).toEqual(["checkpoints", "all"]);
    expect(searchKey("k1")).toEqual(["search", "k1"]);

    expect(budgetsKey(null)).toEqual(["budgets", "list", "today"]);
    expect(budgetsKey("2026-11-18")).toEqual(["budgets", "list", "2026-11-18"]);
    expect(budgetKey("b1", null)).toEqual(["budgets", "detail", "b1", "today"]);
    expect(budgetKey("b1", "2026-11-18")).toEqual([
      "budgets",
      "detail",
      "b1",
      "2026-11-18",
    ]);
    expect(unbudgetedKey(null)).toEqual(["unbudgeted", "today"]);
    expect(unbudgetedKey("2026-11-18")).toEqual(["unbudgeted", "2026-11-18"]);

    expect(
      budgetSuggestionKey({
        period: "month",
        scope: "include",
        categoryIds: ["c2", "c1", "c2"],
      }),
    ).toEqual(
      budgetSuggestionKey({
        period: "month",
        scope: "include",
        categoryIds: ["c1", "c2"],
      }),
    );
    expect(budgetSuggestionKey({ period: "month", scope: "all" })).toEqual(
      budgetSuggestionKey({ period: "month", scope: "all", categoryIds: [] }),
    );

    expect(loansKey).toEqual(["loans", "list"]);
    expect(loanKey("list")).toEqual(["loans", "detail", "list"]);
    expect(loanKey("l1")).not.toEqual(loansKey);
    expect(loanEntriesKey("2026-11")).toEqual(["loan-entries", "2026-11"]);
    expect(loanCandidatesKey).toEqual(["loan-candidates"]);

    expect(jarsKey(null)).toEqual(["jars", "overview", "current"]);
    expect(jarsKey("2026-11")).toEqual(["jars", "overview", "2026-11"]);
    expect(jarKey("j1", null)).toEqual(["jars", "detail", "j1", "current"]);
    expect(jarKey("j1", "2026-11")).toEqual([
      "jars",
      "detail",
      "j1",
      "2026-11",
    ]);
    expect(incomeRulesKey).toEqual(["income-rules"]);
    expect(allocationPreviewKey({ txId: "tx1" })).toEqual([
      "allocation-preview",
      "tx",
      "tx1",
    ]);
    expect(
      allocationPreviewKey({ amount: 1_000_000, categoryId: "c1" }),
    ).toEqual(["allocation-preview", "draft", "c1", 1_000_000]);
    expect(unallocatedIncomeKey).toEqual(["unallocated-income"]);

    const allKeys = [
      balanceKey(null),
      checkpointsKey(null),
      searchKey("k1"),
      budgetsKey(null),
      budgetKey("list", null),
      budgetSuggestionKey({ period: "month", scope: "all" }),
      unbudgetedKey(null),
      loansKey,
      loanKey("list"),
      loanEntriesKey("2026-11"),
      loanCandidatesKey,
      jarsKey(null),
      jarKey("j1", null),
      incomeRulesKey,
      allocationPreviewKey({ txId: "tx1" }),
      allocationPreviewKey({ amount: 100, categoryId: "c1" }),
      unallocatedIncomeKey,
    ].map((k) => JSON.stringify(k));
    expect(new Set(allKeys).size).toBe(allKeys.length);

    expect(DATA_QUERY_FAMILIES.map((k) => k[0])).toEqual([
      "month",
      "categories",
      "stats",
      "balance",
      "checkpoints",
      "search",
      "budgets",
      "unbudgeted",
      "budget-suggestion",
      "loans",
      "loan-entries",
      "loan-candidates",
      "jars",
      "jar-bills",
      "bill-candidates",
      "bill-suggestion",
      "tx-bill-mark",
      "income-rules",
      "allocation-preview",
      "unallocated-income",
      "investments",
      "investment-entries",
      "investment-overview",
      "investment-series",
      "asset-prices",
    ]);
    expect(INVESTMENT_QUERY_FAMILIES.map((k) => k[0])).toEqual([
      "investments",
      "investment-entries",
      "investment-overview",
      "investment-series",
      "month",
      "balance",
      "checkpoints",
      "jars",
    ]);
    expect(BUDGET_QUERY_FAMILIES.map((k) => k[0])).toEqual([
      "budgets",
      "unbudgeted",
    ]);
    expect(LOAN_QUERY_FAMILIES.map((k) => k[0])).toEqual([
      "loans",
      "loan-entries",
      "month",
      "balance",
      "checkpoints",
      "jars",
      "investment-overview",
      "investment-series",
    ]);
    expect(JAR_QUERY_FAMILIES.map((k) => k[0])).toEqual([
      "jars",
      "jar-bills",
      "bill-candidates",
      "bill-suggestion",
      "tx-bill-mark",
      "income-rules",
      "allocation-preview",
      "unallocated-income",
      "month",
      "balance",
      "categories",
      "stats",
    ]);
  });

  function seedAll(qc: QueryClient) {
    const entries = {
      month: ["month", "2026-11"],
      monthNext: ["month", "2026-12"],
      categories: ["categories"],
      categoriesStatsAll: ["categories", "stats-all"],
      categoriesUsage: ["categories", "usage"],
      stats: ["stats", "month", "2026-11-17"],
      balanceNow: balanceKey(null),
      balanceEnd: balanceKey("2026-12-31T23:59:59+07:00"),
      checkpointsMonth: checkpointsKey("2026-11"),
      checkpointsAll: checkpointsKey(null),
      search: searchKey('{"text":"phở"}'),
      budgets: budgetsKey(null),
      budgetDetail: budgetKey("b1", "2026-11-18"),
      unbudgeted: unbudgetedKey(null),
      budgetSuggestion: budgetSuggestionKey({ period: "month", scope: "all" }),
      loans: loansKey,
      loanDetail: loanKey("l1"),
      loanEntries: loanEntriesKey("2026-11"),
      loanCandidates: loanCandidatesKey,
      jars: jarsKey(null),
      jarDetail: jarKey("j1", "2026-11"),
      incomeRules: incomeRulesKey,
      allocationPreview: allocationPreviewKey({ txId: "tx1" }),
      unallocatedIncome: unallocatedIncomeKey,
      investments: investmentsKey,
      investmentDetail: investmentKey("i1"),
      investmentEntries: investmentEntriesKey("2026-11"),
      investmentOverview: investmentOverviewKey,
      investmentSeries: investmentSeriesKey("3m"),
      assetPrices: assetPricesKey({ provider: "phuquy" }),
      syncStatus: ["sync", "status"],
    } as const;
    for (const k of Object.values(entries)) qc.setQueryData(k, 1);
    return entries;
  }

  it("invalidateDataQueries marks every data query stale, not sync status", async () => {
    const qc = new QueryClient();
    const entries = seedAll(qc);
    await invalidateDataQueries(qc);
    for (const [name, k] of Object.entries(entries)) {
      expect(qc.getQueryState(k)?.isInvalidated, name).toBe(
        name !== "syncStatus",
      );
    }
    qc.clear();
  });

  it("invalidateBudgetQueries invalidates budgets + unbudgeted only", async () => {
    const qc = new QueryClient();
    const entries = seedAll(qc);
    await invalidateBudgetQueries(qc);
    const expectedStale = new Set(["budgets", "budgetDetail", "unbudgeted"]);
    for (const [name, k] of Object.entries(entries)) {
      expect(qc.getQueryState(k)?.isInvalidated, name).toBe(
        expectedStale.has(name),
      );
    }
    qc.clear();
  });

  it("invalidateLoanQueries invalidates loans, loan-entries, month, balance, checkpoints and jars", async () => {
    const qc = new QueryClient();
    const entries = seedAll(qc);
    await invalidateLoanQueries(qc);
    const expectedStale = new Set([
      "loans",
      "loanDetail",
      "loanEntries",
      "month",
      "monthNext",
      "balanceNow",
      "balanceEnd",
      "checkpointsMonth",
      "checkpointsAll",
      "jars",
      "jarDetail",
      "investmentOverview",
      "investmentSeries",
    ]);
    for (const [name, k] of Object.entries(entries)) {
      expect(qc.getQueryState(k)?.isInvalidated, name).toBe(
        expectedStale.has(name),
      );
    }
    qc.clear();
  });

  it("invalidateInvestmentQueries invalidates investments, entries, overview, series, month, balance, checkpoints and jars (not prices)", async () => {
    const qc = new QueryClient();
    const entries = seedAll(qc);
    await invalidateInvestmentQueries(qc);
    const expectedStale = new Set([
      "investments",
      "investmentDetail",
      "investmentEntries",
      "investmentOverview",
      "investmentSeries",
      "month",
      "monthNext",
      "balanceNow",
      "balanceEnd",
      "checkpointsMonth",
      "checkpointsAll",
      "jars",
      "jarDetail",
    ]);
    for (const [name, k] of Object.entries(entries)) {
      expect(qc.getQueryState(k)?.isInvalidated, name).toBe(
        expectedStale.has(name),
      );
    }
    qc.clear();
  });

  it("investment keys: distinct per argument", () => {
    expect(investmentKey("a")).not.toEqual(investmentKey("b"));
    expect(investmentSeriesKey("1m")).not.toEqual(investmentSeriesKey("all"));
    expect(assetPricesKey(undefined)).toEqual([
      "asset-prices",
      "all",
      "all",
      "",
      "",
    ]);
    expect(
      assetPricesKey({ provider: "pnj", product: "sjc", from: "2026-11-01" }),
    ).toEqual(["asset-prices", "pnj", "sjc", "2026-11-01", ""]);
  });

  it("invalidateJarQueries invalidates jars, income-rules, allocation-preview, unallocated-income, month, balance, categories and stats", async () => {
    const qc = new QueryClient();
    const entries = seedAll(qc);
    await invalidateJarQueries(qc);
    const expectedStale = new Set([
      "jars",
      "jarDetail",
      "incomeRules",
      "allocationPreview",
      "unallocatedIncome",
      "month",
      "monthNext",
      "balanceNow",
      "balanceEnd",
      "categories",
      "categoriesStatsAll",
      "categoriesUsage",
      "stats",
    ]);
    for (const [name, k] of Object.entries(entries)) {
      expect(qc.getQueryState(k)?.isInvalidated, name).toBe(
        expectedStale.has(name),
      );
    }
    qc.clear();
  });
});
