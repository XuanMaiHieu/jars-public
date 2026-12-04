import {
  type BudgetInput,
  type BudgetPatch,
  type BudgetSuggestQuery,
  type Category,
  type CategoryInput,
  type CheckpointInput,
  type IncomeRuleInput,
  type JarAmountLine,
  type JarDeleteInput,
  type JarInput,
  type JarPatch,
  type JarTransferInput,
  type LoanConversionInput,
  type LoanConversionResult,
  type LoanEntryInput,
  type LoanEntryPatch,
  type LoanInput,
  type LoanPatch,
  type LoanSettleInput,
  type MonthSummary,
  type PreviewAllocationQuery,
  SEARCH_DEFAULT_LIMIT,
  type SearchQuery,
  type StatsPeriod,
  type Transaction,
  type TransactionInput,
} from "@jars/core";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useDataService } from "./data-provider";
import {
  allocationPreviewKey,
  balanceKey,
  budgetKey,
  budgetSuggestionKey,
  budgetsKey,
  checkpointsKey,
  incomeRulesKey,
  invalidateBudgetQueries,
  invalidateDataQueries,
  invalidateJarQueries,
  invalidateLoanQueries,
  jarKey,
  jarsKey,
  loanCandidatesKey,
  loanEntriesKey,
  loanKey,
  loansKey,
  searchKey,
  unallocatedIncomeKey,
  unbudgetedKey,
} from "./query-keys";
import { flattenSearchPages, searchQueryKey } from "./search-query";

export { flattenSearchPages };

export const queryKeys = {
  month: (month: string) => ["month", month] as const,
  months: ["month"] as const,
  balance: balanceKey,
  checkpoints: checkpointsKey,
  categories: ["categories"] as const,
  categoryUsage: ["categories", "usage"] as const,
  syncStatus: ["sync", "status"] as const,
  stats: (period: string, anchor: string) => ["stats", period, anchor] as const,
  statsAll: ["stats"] as const,
  search: searchKey,
  searchAll: ["search"] as const,
  budgets: budgetsKey,
  budget: budgetKey,
  budgetSuggestion: budgetSuggestionKey,
  unbudgeted: unbudgetedKey,
  loans: loansKey,
  loan: loanKey,
  loanEntries: loanEntriesKey,
  loanCandidates: loanCandidatesKey,
  jars: jarsKey,
  jar: jarKey,
  incomeRules: incomeRulesKey,
  allocationPreview: allocationPreviewKey,
  unallocatedIncome: unallocatedIncomeKey,
};

/** A transaction joined with its category (soft-deleted ones included, FR-12). */
export interface MonthRow extends Transaction {
  category: Pick<Category, "name" | "type" | "icon" | "color">;
}

export interface MonthData {
  transactions: MonthRow[];
  summary: MonthSummary;
}

const UNKNOWN_CATEGORY: MonthRow["category"] = {
  name: "Không rõ",
  type: "expense",
  icon: null,
  color: null,
};

/** Transactions + summary of one `YYYY-MM`, fetched together. */
export function useMonth(month: string) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.month(month),
    queryFn: async (): Promise<MonthData> => {
      // The DataService contract returns bare `Transaction`s; join categories
      // here instead of relying on fields the interface does not declare.
      const [rows, summary, cats] = await Promise.all([
        service.listTransactions({ month }),
        service.getMonthSummary(month),
        service.listCategories({ includeDeleted: true }),
      ]);
      const byId = new Map(cats.map((c) => [c.id, c]));
      const transactions = rows.map((t) => ({
        ...t,
        category: byId.get(t.categoryId) ?? UNKNOWN_CATEGORY,
      }));
      return { transactions, summary };
    },
  });
}

/** Stats of the period containing `anchor` (`YYYY-MM-DD`, VN time). */
export function useStats(period: StatsPeriod, anchor: string) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.stats(period, anchor),
    queryFn: () => service.getStats({ period, anchor }),
  });
}

/** Paginated transaction search (50 items per page, keeps previous results while typing). */
export function useSearch(
  q: Omit<SearchQuery, "offset" | "limit">,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useInfiniteQuery({
    queryKey: queryKeys.search(searchQueryKey(q)),
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      service.searchTransactions({
        ...q,
        limit: SEARCH_DEFAULT_LIMIT,
        offset: pageParam,
      }),
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.hasMore && lastPage.items.length > 0
        ? lastPageParam + lastPage.items.length
        : undefined,
    placeholderData: keepPreviousData,
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

export function useCategories() {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => service.listCategories(),
  });
}

/**
 * Live transactions per category, all time. Missing id = 0. Shares the
 * `["categories", ...]` key family, so `invalidateAll` refreshes it too.
 */
export function useCategoryUsage() {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.categoryUsage,
    queryFn: async (): Promise<Map<string, number>> =>
      new Map(
        (await service.getCategoryUsage()).map((u) => [u.categoryId, u.count]),
      ),
  });
}

/**
 * Any write can change every month (totals, balances, category name/icon on
 * rows), categories, stats and checkpoints: invalidate all data families.
 */
function useInvalidateAll() {
  const qc = useQueryClient();
  return () => invalidateDataQueries(qc);
}

export function useCreateTransaction() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: TransactionInput) => service.createTransaction(input),
    onSuccess: invalidate,
  });
}

export function useUpdateTransaction() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (v: { id: string; patch: Partial<TransactionInput> }) =>
      service.updateTransaction(v.id, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteTransaction() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => service.deleteTransaction(id),
    onSuccess: invalidate,
  });
}

export function useRestoreTransaction() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => service.restoreTransaction(id),
    onSuccess: invalidate,
  });
}

export function useCreateCategory() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: CategoryInput) => service.createCategory(input),
    onSuccess: invalidate,
  });
}

export function useUpdateCategory() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (v: { id: string; patch: Partial<CategoryInput> }) =>
      service.updateCategory(v.id, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteCategory() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => service.deleteCategory(id),
    onSuccess: invalidate,
  });
}

const SYNC_STATUS_REFETCH_MS = 15_000;

export function useSyncStatusQuery() {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.syncStatus,
    queryFn: () => service.getSyncStatus(),
    refetchInterval: SYNC_STATUS_REFETCH_MS,
  });
}

export function useSyncNow() {
  const service = useDataService();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => service.syncNow(),
    onSuccess: async (result) => {
      const tasks: Promise<void>[] = [
        qc.invalidateQueries({ queryKey: queryKeys.syncStatus }),
      ];
      if (result.ok && !result.skipped && result.pulled > 0) {
        tasks.push(invalidateDataQueries(qc));
      }
      await Promise.all(tasks);
    },
    onError: async () => {
      await qc.invalidateQueries({ queryKey: queryKeys.syncStatus });
    },
  });
}

// ---------------------------------------------------------------------------
// số dư (PRD-02 §2, ADR 17)

/** Balance at `at` (ISO), default now. */
export function useBalance(at?: string) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.balance(at ?? null),
    queryFn: () => service.getBalance(at),
  });
}

/** Live checkpoints of `YYYY-MM` (all when omitted), newest first, with adjustments. */
export function useCheckpoints(month?: string) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.checkpoints(month ?? null),
    queryFn: () =>
      service.listCheckpoints(month === undefined ? undefined : { month }),
  });
}

export function useCreateCheckpoint() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: CheckpointInput) => service.createCheckpoint(input),
    onSuccess: invalidate,
  });
}

export function useUpdateCheckpoint() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (v: { id: string; patch: Partial<CheckpointInput> }) =>
      service.updateCheckpoint(v.id, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteCheckpoint() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => service.deleteCheckpoint(id),
    onSuccess: invalidate,
  });
}

// ---------------------------------------------------------------------------
// Ngân sách (PRD-04, ADR 18)

function useInvalidateBudgets() {
  const qc = useQueryClient();
  return () => invalidateBudgetQueries(qc);
}

/** Live budgets evaluated at `anchor` (`YYYY-MM-DD`, default today). */
export function useBudgets(anchor?: string) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.budgets(anchor ?? null),
    queryFn: () =>
      service.listBudgets(anchor === undefined ? undefined : { anchor }),
  });
}

/** Detail of one budget evaluated at `anchor` (`YYYY-MM-DD`, default today). */
export function useBudget(
  id: string,
  anchor?: string,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.budget(id, anchor ?? null),
    queryFn: () =>
      service.getBudget(id, anchor === undefined ? undefined : { anchor }),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

/** Suggested limit from recent full periods matching `q`. */
export function useBudgetSuggestion(
  q: BudgetSuggestQuery,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.budgetSuggestion(q),
    queryFn: () => service.suggestBudgetAmount(q),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

/** Expense of anchor's month in categories not covered by any live budget. */
export function useUnbudgetedSpend(anchor?: string) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.unbudgeted(anchor ?? null),
    queryFn: () =>
      service.getUnbudgetedSpend(anchor === undefined ? undefined : { anchor }),
  });
}

export function useCreateBudget() {
  const service = useDataService();
  const invalidate = useInvalidateBudgets();
  return useMutation({
    mutationFn: (input: BudgetInput) => service.createBudget(input),
    onSuccess: invalidate,
  });
}

export function useUpdateBudget() {
  const service = useDataService();
  const invalidate = useInvalidateBudgets();
  return useMutation({
    mutationFn: (v: { id: string; patch: BudgetPatch }) =>
      service.updateBudget(v.id, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteBudget() {
  const service = useDataService();
  const invalidate = useInvalidateBudgets();
  return useMutation({
    mutationFn: (id: string) => service.deleteBudget(id),
    onSuccess: invalidate,
  });
}

export function useRestoreBudget() {
  const service = useDataService();
  const invalidate = useInvalidateBudgets();
  return useMutation({
    mutationFn: (id: string) => service.restoreBudget(id),
    onSuccess: invalidate,
  });
}

export function useReorderBudgets() {
  const service = useDataService();
  const invalidate = useInvalidateBudgets();
  return useMutation({
    mutationFn: (ids: string[]) => service.reorderBudgets(ids),
    onSuccess: invalidate,
  });
}

// ---------------------------------------------------------------------------
// Mượn · nợ (PRD-05, ADR 19)

function useInvalidateLoans() {
  const qc = useQueryClient();
  return () => invalidateLoanQueries(qc);
}

/** Live loans, open first then settled. */
export function useLoans() {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.loans,
    queryFn: () => service.listLoans(),
  });
}

/** Single loan with its entries. */
export function useLoan(id: string, opts?: { enabled?: boolean }) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.loan(id),
    queryFn: () => service.getLoan(id),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

/** Loan entries inside `YYYY-MM` for the month list. */
export function useLoanEntries(month: string) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.loanEntries(month),
    queryFn: () => service.listLoanEntries({ month }),
  });
}

/** Expense transactions whose note mentions "mượn" / "cho vay". */
export function useLoanCandidates() {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.loanCandidates,
    queryFn: () => service.findLoanLikeTransactions(),
  });
}

export function useCreateLoan() {
  const service = useDataService();
  const invalidate = useInvalidateLoans();
  return useMutation({
    mutationFn: (input: LoanInput) => service.createLoan(input),
    onSuccess: invalidate,
  });
}

export function useUpdateLoan() {
  const service = useDataService();
  const invalidate = useInvalidateLoans();
  return useMutation({
    mutationFn: (v: { id: string; patch: LoanPatch }) =>
      service.updateLoan(v.id, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteLoan() {
  const service = useDataService();
  const invalidate = useInvalidateLoans();
  return useMutation({
    mutationFn: (id: string) => service.deleteLoan(id),
    onSuccess: invalidate,
  });
}

export function useRestoreLoan() {
  const service = useDataService();
  const invalidate = useInvalidateLoans();
  return useMutation({
    mutationFn: (id: string) => service.restoreLoan(id),
    onSuccess: invalidate,
  });
}

export function useAddLoanEntry() {
  const service = useDataService();
  const invalidate = useInvalidateLoans();
  return useMutation({
    mutationFn: (v: { loanId: string; input: LoanEntryInput }) =>
      service.addLoanEntry(v.loanId, v.input),
    onSuccess: invalidate,
  });
}

export function useUpdateLoanEntry() {
  const service = useDataService();
  const invalidate = useInvalidateLoans();
  return useMutation({
    mutationFn: (v: { entryId: string; patch: LoanEntryPatch }) =>
      service.updateLoanEntry(v.entryId, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteLoanEntry() {
  const service = useDataService();
  const invalidate = useInvalidateLoans();
  return useMutation({
    mutationFn: (entryId: string) => service.deleteLoanEntry(entryId),
    onSuccess: invalidate,
  });
}

export function useSettleLoan() {
  const service = useDataService();
  const invalidate = useInvalidateLoans();
  return useMutation({
    mutationFn: (v: { id: string; input: LoanSettleInput }) =>
      service.settleLoan(v.id, v.input),
    onSuccess: invalidate,
  });
}

export function useConvertTransactionsToLoans() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: LoanConversionInput) =>
      service.convertTransactionsToLoans(input),
    onSuccess: invalidate,
  });
}

export function useUndoLoanConversion() {
  const service = useDataService();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (result: LoanConversionResult) =>
      service.undoLoanConversion(result),
    onSuccess: invalidate,
  });
}

// ---------------------------------------------------------------------------
// Hũ (PRD-04 v2, ADR 20)

function useInvalidateJars() {
  const qc = useQueryClient();
  return () => invalidateJarQueries(qc);
}

/** Jars overview of `YYYY-MM` (current month when omitted). */
export function useJars(month?: string) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.jars(month ?? null),
    queryFn: () =>
      service.listJars(month === undefined ? undefined : { month }),
  });
}

/** Single jar detail of `YYYY-MM` (current month when omitted). */
export function useJar(
  id: string,
  month?: string,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.jar(id, month ?? null),
    queryFn: () =>
      service.getJar(id, month === undefined ? undefined : { month }),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

export function useIncomeRules() {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.incomeRules,
    queryFn: () => service.listIncomeRules(),
  });
}

export function useAllocationPreview(
  q: PreviewAllocationQuery,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.allocationPreview(q),
    queryFn: () => service.previewAllocation(q),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

export function useUnallocatedIncome() {
  const service = useDataService();
  return useQuery({
    queryKey: queryKeys.unallocatedIncome,
    queryFn: () => service.listUnallocatedIncome(),
  });
}

export function useCreateJar() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (input: JarInput) => service.createJar(input),
    onSuccess: invalidate,
  });
}

export function useUpdateJar() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (v: { id: string; patch: JarPatch }) =>
      service.updateJar(v.id, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteJar() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (v: { id: string; input?: JarDeleteInput }) =>
      service.deleteJar(v.id, v.input),
    onSuccess: invalidate,
  });
}

export function useRestoreJar() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (id: string) => service.restoreJar(id),
    onSuccess: invalidate,
  });
}

export function useReorderJars() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (ids: string[]) => service.reorderJars(ids),
    onSuccess: invalidate,
  });
}

export function useSetCategoryJar() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (v: { categoryId: string; jarId: string | null }) =>
      service.setCategoryJar(v.categoryId, v.jarId),
    onSuccess: invalidate,
  });
}

export function useSetTransactionJar() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (v: { transactionId: string; jarId: string | null }) =>
      service.setTransactionJar(v.transactionId, v.jarId),
    onSuccess: invalidate,
  });
}

export function useSaveIncomeRule() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (input: IncomeRuleInput) => service.saveIncomeRule(input),
    onSuccess: invalidate,
  });
}

export function useDeleteIncomeRule() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (id: string) => service.deleteIncomeRule(id),
    onSuccess: invalidate,
  });
}

export function useApplyAllocation() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (v: { txId: string; lines: JarAmountLine[] }) =>
      service.applyAllocation(v.txId, v.lines),
    onSuccess: invalidate,
  });
}

export function useTransferBetweenJars() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (input: JarTransferInput) => service.transferBetweenJars(input),
    onSuccess: invalidate,
  });
}

export function useSeedJars() {
  const service = useDataService();
  const invalidate = useInvalidateJars();
  return useMutation({
    mutationFn: (lines: JarAmountLine[]) => service.seedJars(lines),
    onSuccess: invalidate,
  });
}
