import type { JarsDb } from "./db";
import { JarsError } from "./domain/errors";
import type {
  GoalCycleMark,
  JarBill,
  JarBillMark,
} from "./domain/jar-plan-types";
import type {
  BillCandidateView,
  TransactionBillSuggestion,
} from "./domain/jar-plan-views";
import type {
  CategoryPatch,
  CheckpointPatch,
  TransactionPatch,
} from "./domain/schemas";
import type {
  BillPaidInput,
  BillSkipInput,
  GoalCycleSkipInput,
  JarBillInput,
  JarBillPatch,
} from "./domain/schemas.jar-plans";
import type {
  AllocationPreview,
  AssetPrice,
  AssetPriceInput,
  AssetPriceQuery,
  BalanceInfo,
  Budget,
  BudgetDetail,
  BudgetInput,
  BudgetPatch,
  BudgetSuggestQuery,
  BudgetView,
  Category,
  CategoryInput,
  CategoryUsage,
  Checkpoint,
  CheckpointInput,
  CheckpointListItem,
  DataService,
  IncomeRule,
  IncomeRuleInput,
  Investment,
  InvestmentDetail,
  InvestmentEntryInput,
  InvestmentEntryListItem,
  InvestmentEntryPatch,
  InvestmentInput,
  InvestmentOverview,
  InvestmentPatch,
  InvestmentSeries,
  InvestmentSeriesRange,
  InvestmentView,
  Jar,
  JarAmountLine,
  JarDeleteInput,
  JarDetail,
  JarEntry,
  JarInput,
  JarPatch,
  JarsOverview,
  JarTransferInput,
  JarTransferResult,
  Loan,
  LoanConversionInput,
  LoanConversionResult,
  LoanDetail,
  LoanEntryInput,
  LoanEntryListItem,
  LoanEntryPatch,
  LoanInput,
  LoanLikeTransaction,
  LoanPatch,
  LoanSettleInput,
  LoanView,
  MonthSummary,
  Origin,
  PreviewAllocationQuery,
  SyncResult,
  SyncStatus,
  Transaction,
  TransactionInput,
  UnallocatedIncome,
  UnbudgetedSpend,
} from "./domain/types";
import type { SearchQuery, SearchResult } from "./search/types";
import {
  createContext,
  createServices,
  type ServiceContext,
  type TransactionListItem,
} from "./services";
import type { StatsQuery, StatsResult } from "./stats/types";

/**
 * Plug-in point for the sync engine: `createSyncRunner` (sync/runner.ts).
 * `force` = manual sync (bypasses backoff / halt, not the in-flight lock).
 */
export interface SyncRunner {
  run(opts?: SyncRunOptions): Promise<SyncResult>;
  status(): SyncStatus;
}

export interface SyncRunOptions {
  /** Manual sync: ignore backoff / halt (the in-flight lock still applies). */
  force?: boolean;
}

export interface LocalDataServiceOptions {
  origin: Origin;
  now?: ServiceContext["now"];
  newId?: ServiceContext["newId"];
  syncRunner?: SyncRunner;
}

const NOT_CONFIGURED_STATUS: SyncStatus = {
  configured: false,
  running: false,
  lastSyncAt: null,
  lastResult: null,
  recentLogs: [],
};

/** `DataService` over a local Drizzle SQLite DB (async wrappers over sync services). */
export class LocalDataService implements DataService {
  private readonly svc: ReturnType<typeof createServices>;
  private readonly syncRunner: SyncRunner | undefined;

  constructor(db: JarsDb, opts: LocalDataServiceOptions) {
    const overrides: Partial<Omit<ServiceContext, "origin">> = {};
    if (opts.now) overrides.now = opts.now;
    if (opts.newId) overrides.newId = opts.newId;
    this.svc = createServices(db, createContext(opts.origin, overrides));
    this.syncRunner = opts.syncRunner;
  }

  private call<T>(fn: () => T): Promise<T> {
    try {
      return Promise.resolve(fn());
    } catch (e) {
      return Promise.reject(e);
    }
  }

  listTransactions(q: { month: string }): Promise<TransactionListItem[]> {
    return this.call(() => this.svc.transactions.listByMonth(q.month));
  }
  getMonthSummary(month: string): Promise<MonthSummary> {
    return this.call(() => ({
      ...this.svc.transactions.monthSummary(month),
      ...this.svc.checkpoints.monthBalances(month),
      // loan entries change the balance, never income / expense (PRD-05 §2)
      loanNet: this.svc.loans.monthNet(month),
      // buying / selling gold changes the cash balance only (PRD-06 §4)
      investNet: this.svc.investments.monthNet(month),
    }));
  }
  createTransaction(input: TransactionInput): Promise<Transaction> {
    return this.call(() => this.svc.transactions.create(input));
  }
  updateTransaction(id: string, patch: TransactionPatch): Promise<Transaction> {
    return this.call(() => this.svc.transactions.update(id, patch));
  }
  deleteTransaction(id: string): Promise<void> {
    return this.call(() => this.svc.transactions.softDelete(id));
  }
  restoreTransaction(id: string): Promise<Transaction> {
    return this.call(() => this.svc.transactions.restore(id));
  }
  listCategories(opts?: { includeDeleted?: boolean }): Promise<Category[]> {
    return this.call(() => this.svc.categories.list(opts));
  }
  createCategory(input: CategoryInput): Promise<Category> {
    return this.call(() => this.svc.categories.create(input));
  }
  updateCategory(id: string, patch: CategoryPatch): Promise<Category> {
    return this.call(() => this.svc.categories.update(id, patch));
  }
  getCategoryUsage(): Promise<CategoryUsage[]> {
    return this.call(() => this.svc.categories.usage());
  }
  deleteCategory(id: string): Promise<void> {
    return this.call(() => this.svc.categories.softDelete(id));
  }

  getStats(q: StatsQuery): Promise<StatsResult> {
    return this.call(() => this.svc.stats.getStats(q));
  }
  searchTransactions(q: SearchQuery): Promise<SearchResult> {
    return this.call(() => this.svc.search.search(q));
  }
  // số dư (PRD-02 §2)
  listCheckpoints(q?: { month?: string }): Promise<CheckpointListItem[]> {
    return this.call(() => this.svc.checkpoints.list(q));
  }
  createCheckpoint(input: CheckpointInput): Promise<Checkpoint> {
    return this.call(() => this.svc.checkpoints.create(input));
  }
  updateCheckpoint(id: string, patch: CheckpointPatch): Promise<Checkpoint> {
    return this.call(() => this.svc.checkpoints.update(id, patch));
  }
  deleteCheckpoint(id: string): Promise<void> {
    return this.call(() => this.svc.checkpoints.softDelete(id));
  }
  getBalance(at?: string): Promise<BalanceInfo> {
    return this.call(() => this.svc.checkpoints.balance(at));
  }

  listBudgets(q?: { anchor?: string }): Promise<BudgetView[]> {
    return this.call(() => this.svc.budgets.list(q));
  }
  getBudget(id: string, q?: { anchor?: string }): Promise<BudgetDetail> {
    return this.call(() => this.svc.budgets.get(id, q));
  }
  createBudget(input: BudgetInput): Promise<Budget> {
    return this.call(() => this.svc.budgets.create(input));
  }
  updateBudget(id: string, patch: BudgetPatch): Promise<Budget> {
    return this.call(() => this.svc.budgets.update(id, patch));
  }
  deleteBudget(id: string): Promise<void> {
    return this.call(() => this.svc.budgets.softDelete(id));
  }
  restoreBudget(id: string): Promise<Budget> {
    return this.call(() => this.svc.budgets.restore(id));
  }
  reorderBudgets(ids: string[]): Promise<void> {
    return this.call(() => this.svc.budgets.reorder(ids));
  }
  suggestBudgetAmount(q: BudgetSuggestQuery): Promise<number | null> {
    return this.call(() => this.svc.budgets.suggestAmount(q));
  }
  getUnbudgetedSpend(q?: { anchor?: string }): Promise<UnbudgetedSpend> {
    return this.call(() => this.svc.budgets.unbudgeted(q));
  }
  // mượn · nợ (PRD-05)
  listLoans(): Promise<LoanView[]> {
    return this.call(() => this.svc.loans.list());
  }
  getLoan(id: string): Promise<LoanDetail> {
    return this.call(() => this.svc.loans.get(id));
  }
  createLoan(input: LoanInput): Promise<LoanDetail> {
    return this.call(() => this.svc.loans.create(input));
  }
  updateLoan(id: string, patch: LoanPatch): Promise<Loan> {
    return this.call(() => this.svc.loans.update(id, patch));
  }
  deleteLoan(id: string): Promise<void> {
    return this.call(() => this.svc.loans.softDelete(id));
  }
  restoreLoan(id: string): Promise<LoanDetail> {
    return this.call(() => this.svc.loans.restore(id));
  }
  addLoanEntry(loanId: string, input: LoanEntryInput): Promise<LoanDetail> {
    return this.call(() => this.svc.loans.addEntry(loanId, input));
  }
  updateLoanEntry(entryId: string, patch: LoanEntryPatch): Promise<LoanDetail> {
    return this.call(() => this.svc.loans.updateEntry(entryId, patch));
  }
  deleteLoanEntry(entryId: string): Promise<LoanDetail> {
    return this.call(() => this.svc.loans.deleteEntry(entryId));
  }
  settleLoan(id: string, input: LoanSettleInput): Promise<LoanDetail> {
    return this.call(() => this.svc.loans.settle(id, input));
  }
  listLoanEntries(q: { month: string }): Promise<LoanEntryListItem[]> {
    return this.call(() => this.svc.loans.listEntries(q.month));
  }
  findLoanLikeTransactions(): Promise<LoanLikeTransaction[]> {
    return this.call(() => this.svc.loans.findLoanLike());
  }
  convertTransactionsToLoans(
    input: LoanConversionInput,
  ): Promise<LoanConversionResult> {
    return this.call(() => this.svc.loans.convert(input));
  }
  undoLoanConversion(result: LoanConversionResult): Promise<void> {
    return this.call(() => this.svc.loans.undoConversion(result));
  }
  // ── Hũ (PRD-04 v2, ADR 20) ──
  listJars(q?: { month?: string }): Promise<JarsOverview> {
    return this.call(() => this.svc.jars.list(q));
  }
  getJar(id: string, q?: { month?: string }): Promise<JarDetail> {
    return this.call(() => this.svc.jars.get(id, q));
  }
  createJar(input: JarInput): Promise<Jar> {
    return this.call(() => this.svc.jars.create(input));
  }
  updateJar(id: string, patch: JarPatch): Promise<Jar> {
    return this.call(() => this.svc.jars.update(id, patch));
  }
  deleteJar(id: string, input?: JarDeleteInput): Promise<void> {
    return this.call(() => this.svc.jars.softDelete(id, input));
  }
  restoreJar(id: string): Promise<Jar> {
    return this.call(() => this.svc.jars.restore(id));
  }
  reorderJars(ids: string[]): Promise<void> {
    return this.call(() => this.svc.jars.reorder(ids));
  }
  setCategoryJar(categoryId: string, jarId: string | null): Promise<void> {
    return this.call(() => this.svc.jars.setCategoryJar(categoryId, jarId));
  }
  setTransactionJar(
    transactionId: string,
    jarId: string | null,
  ): Promise<void> {
    return this.call(() =>
      this.svc.jars.setTransactionJar(transactionId, jarId),
    );
  }
  listIncomeRules(): Promise<IncomeRule[]> {
    return this.call(() => this.svc.jars.listIncomeRules());
  }
  saveIncomeRule(input: IncomeRuleInput): Promise<IncomeRule> {
    return this.call(() => this.svc.jars.saveIncomeRule(input));
  }
  deleteIncomeRule(id: string): Promise<void> {
    return this.call(() => this.svc.jars.deleteIncomeRule(id));
  }
  previewAllocation(q: PreviewAllocationQuery): Promise<AllocationPreview> {
    return this.call(() => this.svc.jars.previewAllocation(q));
  }
  applyAllocation(txId: string, lines: JarAmountLine[]): Promise<JarEntry[]> {
    return this.call(() => this.svc.jars.applyAllocation(txId, lines));
  }
  transferBetweenJars(input: JarTransferInput): Promise<JarTransferResult> {
    return this.call(() => this.svc.jars.transferBetweenJars(input));
  }
  seedJars(lines: JarAmountLine[]): Promise<JarEntry[]> {
    return this.call(() => this.svc.jars.seedJars(lines));
  }
  listUnallocatedIncome(): Promise<UnallocatedIncome[]> {
    return this.call(() => this.svc.jars.listUnallocatedIncome());
  }
  // ── Khoản cố định & kỳ mục tiêu (PRD-07, PRD-08) ──
  listJarBills(jarId?: string): Promise<JarBill[]> {
    return this.call(() => this.svc.jars.listBills(jarId));
  }
  createJarBill(input: JarBillInput): Promise<JarBill> {
    return this.call(() => this.svc.jars.createBill(input));
  }
  updateJarBill(id: string, patch: JarBillPatch): Promise<JarBill> {
    return this.call(() => this.svc.jars.updateBill(id, patch));
  }
  deleteJarBill(id: string): Promise<void> {
    return this.call(() => this.svc.jars.deleteBill(id));
  }
  markBillPaid(input: BillPaidInput): Promise<JarBillMark> {
    return this.call(() => this.svc.jars.markBillPaid(input));
  }
  skipBill(input: BillSkipInput): Promise<JarBillMark> {
    return this.call(() => this.svc.jars.skipBill(input));
  }
  unmarkBill(markId: string): Promise<void> {
    return this.call(() => this.svc.jars.unmarkBill(markId));
  }
  billCandidates(billId: string, month: string): Promise<BillCandidateView[]> {
    return this.call(() => this.svc.jars.billCandidates(billId, month));
  }
  suggestBillForTransaction(
    txId: string,
  ): Promise<TransactionBillSuggestion | null> {
    return this.call(() => this.svc.jars.suggestBillForTransaction(txId));
  }
  getTransactionBillMark(txId: string): Promise<JarBillMark | null> {
    return this.call(() => this.svc.jars.getTransactionBillMark(txId));
  }
  skipGoalCycle(input: GoalCycleSkipInput): Promise<GoalCycleMark> {
    return this.call(() => this.svc.jars.skipGoalCycle(input));
  }
  unskipGoalCycle(input: GoalCycleSkipInput): Promise<void> {
    return this.call(() => this.svc.jars.unskipGoalCycle(input));
  }
  // ── Đầu tư (PRD-06, ADR 21) ──
  listInvestments(): Promise<InvestmentView[]> {
    return this.call(() => this.svc.investments.list());
  }
  getInvestment(id: string): Promise<InvestmentDetail> {
    return this.call(() => this.svc.investments.get(id));
  }
  createInvestment(input: InvestmentInput): Promise<InvestmentDetail> {
    return this.call(() => this.svc.investments.create(input));
  }
  updateInvestment(id: string, patch: InvestmentPatch): Promise<Investment> {
    return this.call(() => this.svc.investments.update(id, patch));
  }
  deleteInvestment(id: string): Promise<void> {
    return this.call(() => this.svc.investments.softDelete(id));
  }
  restoreInvestment(id: string): Promise<InvestmentDetail> {
    return this.call(() => this.svc.investments.restore(id));
  }
  addInvestmentEntry(
    investmentId: string,
    input: InvestmentEntryInput,
  ): Promise<InvestmentDetail> {
    return this.call(() => this.svc.investments.addEntry(investmentId, input));
  }
  updateInvestmentEntry(
    entryId: string,
    patch: InvestmentEntryPatch,
  ): Promise<InvestmentDetail> {
    return this.call(() => this.svc.investments.updateEntry(entryId, patch));
  }
  deleteInvestmentEntry(entryId: string): Promise<InvestmentDetail> {
    return this.call(() => this.svc.investments.deleteEntry(entryId));
  }
  restoreInvestmentEntry(entryId: string): Promise<InvestmentDetail> {
    return this.call(() => this.svc.investments.restoreEntry(entryId));
  }
  listInvestmentEntries(q: {
    month: string;
  }): Promise<InvestmentEntryListItem[]> {
    return this.call(() => this.svc.investments.listEntries(q.month));
  }
  listAssetPrices(q?: AssetPriceQuery): Promise<AssetPrice[]> {
    return this.call(() => this.svc.investments.listPrices(q));
  }
  /**
   * Server-side only (the price fetcher, PRD-06 §5): not part of
   * `DataService`, clients never write prices. Not wrapped by the sync
   * write hooks either: the caller schedules the sync.
   */
  upsertAssetPrice(input: AssetPriceInput): Promise<AssetPrice> {
    return this.call(() => this.svc.investments.upsertPrice(input));
  }
  getInvestmentOverview(): Promise<InvestmentOverview> {
    return this.call(() => this.svc.investments.overview());
  }
  getInvestmentSeries(range: InvestmentSeriesRange): Promise<InvestmentSeries> {
    return this.call(() => this.svc.investments.series(range));
  }
  getSyncStatus(): Promise<SyncStatus> {
    return this.call(() =>
      this.syncRunner ? this.syncRunner.status() : NOT_CONFIGURED_STATUS,
    );
  }
  syncNow(): Promise<SyncResult> {
    if (!this.syncRunner) {
      return Promise.reject(new JarsError("SYNC_NOT_CONFIGURED"));
    }
    // Manual "Đồng bộ ngay": bypass backoff (schedulers call run() directly).
    return this.syncRunner.run({ force: true });
  }
}
