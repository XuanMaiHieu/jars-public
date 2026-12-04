import type {
  AllocationPreview,
  AssetPrice,
  AssetPriceQuery,
  BalanceInfo,
  BillCandidateView,
  BillPaidInput,
  BillSkipInput,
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
  GoalCycleMark,
  GoalCycleSkipInput,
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
  JarBill,
  JarBillInput,
  JarBillMark,
  JarBillPatch,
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
  PreviewAllocationQuery,
  SearchQuery,
  SearchResult,
  StatsQuery,
  StatsResult,
  SyncResult,
  SyncStatus,
  Transaction,
  TransactionBillSuggestion,
  TransactionInput,
  TransactionListItem,
  UnallocatedIncome,
  UnbudgetedSpend,
} from "@jars/core";
// Type-only: the one allowed apps/client -> apps/server edge (depcruise).
import type { AppType } from "@jars/server";
import { hc } from "hono/client";
import { errorFromResponse, NetworkError, type RpcResponse } from "./errors";
import { createHttpJarPlans } from "./http-jar-plans";
import { searchQueryToParams } from "./search-query";

export interface HttpDataServiceOptions {
  /** Origin of apps/server, no trailing slash. */
  baseUrl: string;
  /** Injected in tests. */
  fetch?: typeof fetch;
}

type CategoryPatchInput = Partial<CategoryInput>;
type TransactionPatchInput = Partial<TransactionInput>;
type CheckpointPatchInput = Partial<CheckpointInput>;

/**
 * `DataService` over apps/server (Hono RPC). Errors come back as `JarsError`
 * (server codes) or `NetworkError` (fetch failed).
 */
export class HttpDataService implements DataService {
  private readonly api: ReturnType<typeof hc<AppType>>["api"];
  private readonly jarPlans: ReturnType<typeof createHttpJarPlans>;

  constructor(opts: HttpDataServiceOptions) {
    this.api = hc<AppType>(
      opts.baseUrl,
      opts.fetch ? { fetch: opts.fetch } : {},
    ).api;
    this.jarPlans = createHttpJarPlans({
      api: this.api,
      json: (call) => this.json(call),
      send: (call) => this.send(call),
    });
  }

  private async send(call: () => Promise<RpcResponse>): Promise<RpcResponse> {
    let res: RpcResponse;
    try {
      res = await call();
    } catch (cause) {
      throw new NetworkError(cause);
    }
    if (!res.ok) throw await errorFromResponse(res);
    return res;
  }

  private async json<T>(call: () => Promise<RpcResponse>): Promise<T> {
    const res = await this.send(call);
    return (await res.json()) as T;
  }

  listTransactions(q: { month: string }): Promise<TransactionListItem[]> {
    return this.json(() =>
      this.api.transactions.$get({ query: { month: q.month } } as never),
    );
  }
  getMonthSummary(month: string): Promise<MonthSummary> {
    return this.json(() =>
      this.api.summary.$get({ query: { month } } as never),
    );
  }
  createTransaction(input: TransactionInput): Promise<Transaction> {
    return this.json(() =>
      this.api.transactions.$post({ json: input } as never),
    );
  }
  updateTransaction(
    id: string,
    patch: TransactionPatchInput,
  ): Promise<Transaction> {
    return this.json(() =>
      this.api.transactions[":id"].$patch({
        param: { id },
        json: patch,
      } as never),
    );
  }
  async deleteTransaction(id: string): Promise<void> {
    await this.send(() =>
      this.api.transactions[":id"].$delete({ param: { id } }),
    );
  }

  restoreTransaction(id: string): Promise<Transaction> {
    return this.json(() =>
      this.api.transactions[":id"].restore.$post({ param: { id } }),
    );
  }

  getCategoryUsage(): Promise<CategoryUsage[]> {
    return this.json(() => this.api.categories.usage.$get());
  }

  listCategories(opts?: { includeDeleted?: boolean }): Promise<Category[]> {
    return this.json(() =>
      this.api.categories.$get({
        query: { includeDeleted: opts?.includeDeleted ? "true" : "false" },
      } as never),
    );
  }
  createCategory(input: CategoryInput): Promise<Category> {
    return this.json(() => this.api.categories.$post({ json: input } as never));
  }
  updateCategory(id: string, patch: CategoryPatchInput): Promise<Category> {
    return this.json(() =>
      this.api.categories[":id"].$patch({
        param: { id },
        json: patch,
      } as never),
    );
  }
  async deleteCategory(id: string): Promise<void> {
    await this.send(() =>
      this.api.categories[":id"].$delete({ param: { id } }),
    );
  }

  searchTransactions(q: SearchQuery): Promise<SearchResult> {
    return this.json(() =>
      this.api.search.$get({ query: searchQueryToParams(q) } as never),
    );
  }

  getStats(q: StatsQuery): Promise<StatsResult> {
    return this.json(() =>
      this.api.stats.$get({
        query: { period: q.period, anchor: q.anchor },
      } as never),
    );
  }
  // số dư (PRD-02 §2)
  listCheckpoints(q?: { month?: string }): Promise<CheckpointListItem[]> {
    return this.json(() =>
      this.api.checkpoints.$get({
        query: q?.month === undefined ? {} : { month: q.month },
      } as never),
    );
  }
  createCheckpoint(input: CheckpointInput): Promise<Checkpoint> {
    return this.json(() =>
      this.api.checkpoints.$post({ json: input } as never),
    );
  }
  updateCheckpoint(
    id: string,
    patch: CheckpointPatchInput,
  ): Promise<Checkpoint> {
    return this.json(() =>
      this.api.checkpoints[":id"].$patch({
        param: { id },
        json: patch,
      } as never),
    );
  }
  async deleteCheckpoint(id: string): Promise<void> {
    await this.send(() =>
      this.api.checkpoints[":id"].$delete({ param: { id } }),
    );
  }
  getBalance(at?: string): Promise<BalanceInfo> {
    return this.json(() =>
      this.api.balance.$get({
        query: at === undefined ? {} : { at },
      } as never),
    );
  }

  getSyncStatus(): Promise<SyncStatus> {
    return this.json(() => this.api.sync.status.$get());
  }
  syncNow(): Promise<SyncResult> {
    return this.json(() => this.api.sync.$post());
  }

  // ── Ngân sách (PRD-04) ──
  listBudgets(q?: { anchor?: string }): Promise<BudgetView[]> {
    return this.json(() =>
      this.api.budgets.$get({
        query: q?.anchor === undefined ? {} : { anchor: q.anchor },
      } as never),
    );
  }
  getBudget(id: string, q?: { anchor?: string }): Promise<BudgetDetail> {
    return this.json(() =>
      this.api.budgets[":id"].$get({
        param: { id },
        query: q?.anchor === undefined ? {} : { anchor: q.anchor },
      } as never),
    );
  }
  createBudget(input: BudgetInput): Promise<Budget> {
    return this.json(() => this.api.budgets.$post({ json: input } as never));
  }
  updateBudget(id: string, patch: BudgetPatch): Promise<Budget> {
    return this.json(() =>
      this.api.budgets[":id"].$patch({
        param: { id },
        json: patch,
      } as never),
    );
  }
  async deleteBudget(id: string): Promise<void> {
    await this.send(() => this.api.budgets[":id"].$delete({ param: { id } }));
  }
  restoreBudget(id: string): Promise<Budget> {
    return this.json(() =>
      this.api.budgets[":id"].restore.$post({ param: { id } }),
    );
  }
  async reorderBudgets(ids: string[]): Promise<void> {
    await this.send(() =>
      this.api.budgets.order.$put({ json: { ids } } as never),
    );
  }
  async suggestBudgetAmount(q: BudgetSuggestQuery): Promise<number | null> {
    const res = await this.json<{ amount: number | null }>(() =>
      this.api.budgets.suggest.$post({ json: q } as never),
    );
    return res.amount;
  }
  getUnbudgetedSpend(q?: { anchor?: string }): Promise<UnbudgetedSpend> {
    return this.json(() =>
      this.api["budgets-unbudgeted"].$get({
        query: q?.anchor === undefined ? {} : { anchor: q.anchor },
      } as never),
    );
  }

  // ── Mượn · nợ (PRD-05) ──
  listLoans(): Promise<LoanView[]> {
    return this.json(() => this.api.loans.$get());
  }
  getLoan(id: string): Promise<LoanDetail> {
    return this.json(() => this.api.loans[":id"].$get({ param: { id } }));
  }
  createLoan(input: LoanInput): Promise<LoanDetail> {
    return this.json(() => this.api.loans.$post({ json: input } as never));
  }
  updateLoan(id: string, patch: LoanPatch): Promise<Loan> {
    return this.json(() =>
      this.api.loans[":id"].$patch({
        param: { id },
        json: patch,
      } as never),
    );
  }
  async deleteLoan(id: string): Promise<void> {
    await this.send(() => this.api.loans[":id"].$delete({ param: { id } }));
  }
  restoreLoan(id: string): Promise<LoanDetail> {
    return this.json(() =>
      this.api.loans[":id"].restore.$post({ param: { id } }),
    );
  }
  addLoanEntry(loanId: string, input: LoanEntryInput): Promise<LoanDetail> {
    return this.json(() =>
      this.api.loans[":id"].entries.$post({
        param: { id: loanId },
        json: input,
      } as never),
    );
  }
  updateLoanEntry(entryId: string, patch: LoanEntryPatch): Promise<LoanDetail> {
    return this.json(() =>
      this.api["loan-entries"][":id"].$patch({
        param: { id: entryId },
        json: patch,
      } as never),
    );
  }
  deleteLoanEntry(entryId: string): Promise<LoanDetail> {
    return this.json(() =>
      this.api["loan-entries"][":id"].$delete({ param: { id: entryId } }),
    );
  }
  settleLoan(id: string, input: LoanSettleInput): Promise<LoanDetail> {
    return this.json(() =>
      this.api.loans[":id"].settle.$post({
        param: { id },
        json: input,
      } as never),
    );
  }
  listLoanEntries(q: { month: string }): Promise<LoanEntryListItem[]> {
    return this.json(() =>
      this.api["loan-entries"].$get({ query: { month: q.month } } as never),
    );
  }
  findLoanLikeTransactions(): Promise<LoanLikeTransaction[]> {
    return this.json(() => this.api["loan-candidates"].$get());
  }
  convertTransactionsToLoans(
    input: LoanConversionInput,
  ): Promise<LoanConversionResult> {
    return this.json(() =>
      this.api["loan-conversions"].$post({ json: input } as never),
    );
  }
  async undoLoanConversion(result: LoanConversionResult): Promise<void> {
    await this.send(() =>
      this.api["loan-conversions"].undo.$post({ json: result } as never),
    );
  }

  // ── Hũ (PRD-04 v2, ADR 20) ──
  listJars(q?: { month?: string }): Promise<JarsOverview> {
    return this.json(() =>
      this.api.jars.$get({
        query: q?.month === undefined ? {} : { month: q.month },
      } as never),
    );
  }
  getJar(id: string, q?: { month?: string }): Promise<JarDetail> {
    return this.json(() =>
      this.api.jars[":id"].$get({
        param: { id },
        query: q?.month === undefined ? {} : { month: q.month },
      } as never),
    );
  }
  createJar(input: JarInput): Promise<Jar> {
    return this.json(() => this.api.jars.$post({ json: input } as never));
  }
  updateJar(id: string, patch: JarPatch): Promise<Jar> {
    return this.json(() =>
      this.api.jars[":id"].$patch({
        param: { id },
        json: patch,
      } as never),
    );
  }
  async deleteJar(id: string, input?: JarDeleteInput): Promise<void> {
    await this.send(() =>
      this.api.jars[":id"].$delete({
        param: { id },
        ...(input === undefined ? {} : { json: input }),
      } as never),
    );
  }
  restoreJar(id: string): Promise<Jar> {
    return this.json(() =>
      this.api.jars[":id"].restore.$post({ param: { id } }),
    );
  }
  async reorderJars(ids: string[]): Promise<void> {
    await this.send(() => this.api.jars.order.$put({ json: { ids } } as never));
  }
  async setCategoryJar(
    categoryId: string,
    jarId: string | null,
  ): Promise<void> {
    await this.send(() =>
      this.api.categories[":id"].jar.$put({
        param: { id: categoryId },
        json: { jarId },
      } as never),
    );
  }
  async setTransactionJar(
    transactionId: string,
    jarId: string | null,
  ): Promise<void> {
    await this.send(() =>
      this.api.transactions[":id"].jar.$put({
        param: { id: transactionId },
        json: { jarId },
      } as never),
    );
  }
  listIncomeRules(): Promise<IncomeRule[]> {
    return this.json(() => this.api["income-rules"].$get());
  }
  saveIncomeRule(input: IncomeRuleInput): Promise<IncomeRule> {
    return this.json(() =>
      this.api["income-rules"].$put({ json: input } as never),
    );
  }
  async deleteIncomeRule(id: string): Promise<void> {
    await this.send(() =>
      this.api["income-rules"][":id"].$delete({ param: { id } }),
    );
  }
  previewAllocation(q: PreviewAllocationQuery): Promise<AllocationPreview> {
    return this.json(() =>
      this.api.jars["preview-allocation"].$post({ json: q } as never),
    );
  }
  applyAllocation(txId: string, lines: JarAmountLine[]): Promise<JarEntry[]> {
    return this.json(() =>
      this.api.jars.allocations[":txId"].$post({
        param: { txId },
        json: { lines },
      } as never),
    );
  }
  transferBetweenJars(input: JarTransferInput): Promise<JarTransferResult> {
    return this.json(() =>
      this.api.jars.transfer.$post({ json: input } as never),
    );
  }
  seedJars(lines: JarAmountLine[]): Promise<JarEntry[]> {
    return this.json(() =>
      this.api.jars.seed.$post({ json: { lines } } as never),
    );
  }
  listUnallocatedIncome(): Promise<UnallocatedIncome[]> {
    return this.json(() => this.api.jars["unallocated-income"].$get());
  }
  // ── Khoản cố định & kỳ mục tiêu (PRD-07, PRD-08) ──
  listJarBills(jarId?: string): Promise<JarBill[]> {
    return this.jarPlans.listJarBills(jarId);
  }
  createJarBill(input: JarBillInput): Promise<JarBill> {
    return this.jarPlans.createJarBill(input);
  }
  updateJarBill(id: string, patch: JarBillPatch): Promise<JarBill> {
    return this.jarPlans.updateJarBill(id, patch);
  }
  deleteJarBill(id: string): Promise<void> {
    return this.jarPlans.deleteJarBill(id);
  }
  markBillPaid(input: BillPaidInput): Promise<JarBillMark> {
    return this.jarPlans.markBillPaid(input);
  }
  skipBill(input: BillSkipInput): Promise<JarBillMark> {
    return this.jarPlans.skipBill(input);
  }
  unmarkBill(markId: string): Promise<void> {
    return this.jarPlans.unmarkBill(markId);
  }
  billCandidates(billId: string, month: string): Promise<BillCandidateView[]> {
    return this.jarPlans.billCandidates(billId, month);
  }
  suggestBillForTransaction(
    txId: string,
  ): Promise<TransactionBillSuggestion | null> {
    return this.jarPlans.suggestBillForTransaction(txId);
  }
  getTransactionBillMark(txId: string): Promise<JarBillMark | null> {
    return this.jarPlans.getTransactionBillMark(txId);
  }
  skipGoalCycle(input: GoalCycleSkipInput): Promise<GoalCycleMark> {
    return this.jarPlans.skipGoalCycle(input);
  }
  unskipGoalCycle(input: GoalCycleSkipInput): Promise<void> {
    return this.jarPlans.unskipGoalCycle(input);
  }

  // ── Đầu tư (PRD-06, ADR 21) ──
  listInvestments(): Promise<InvestmentView[]> {
    return this.json(() => this.api.investments.$get());
  }
  getInvestment(id: string): Promise<InvestmentDetail> {
    return this.json(() => this.api.investments[":id"].$get({ param: { id } }));
  }
  createInvestment(input: InvestmentInput): Promise<InvestmentDetail> {
    return this.json(() =>
      this.api.investments.$post({ json: input } as never),
    );
  }
  updateInvestment(id: string, patch: InvestmentPatch): Promise<Investment> {
    return this.json(() =>
      this.api.investments[":id"].$patch({
        param: { id },
        json: patch,
      } as never),
    );
  }
  async deleteInvestment(id: string): Promise<void> {
    await this.send(() =>
      this.api.investments[":id"].$delete({ param: { id } }),
    );
  }
  restoreInvestment(id: string): Promise<InvestmentDetail> {
    return this.json(() =>
      this.api.investments[":id"].restore.$post({ param: { id } }),
    );
  }
  addInvestmentEntry(
    investmentId: string,
    input: InvestmentEntryInput,
  ): Promise<InvestmentDetail> {
    return this.json(() =>
      this.api.investments[":id"].entries.$post({
        param: { id: investmentId },
        json: input,
      } as never),
    );
  }
  updateInvestmentEntry(
    entryId: string,
    patch: InvestmentEntryPatch,
  ): Promise<InvestmentDetail> {
    return this.json(() =>
      this.api["investment-entries"][":id"].$patch({
        param: { id: entryId },
        json: patch,
      } as never),
    );
  }
  deleteInvestmentEntry(entryId: string): Promise<InvestmentDetail> {
    return this.json(() =>
      this.api["investment-entries"][":id"].$delete({
        param: { id: entryId },
      }),
    );
  }
  restoreInvestmentEntry(entryId: string): Promise<InvestmentDetail> {
    return this.json(() =>
      this.api["investment-entries"][":id"].restore.$post({
        param: { id: entryId },
      }),
    );
  }
  listInvestmentEntries(q: {
    month: string;
  }): Promise<InvestmentEntryListItem[]> {
    return this.json(() =>
      this.api["investment-entries"].$get({
        query: { month: q.month },
      } as never),
    );
  }
  listAssetPrices(q?: AssetPriceQuery): Promise<AssetPrice[]> {
    const query: Record<string, string> = {};
    if (q?.provider !== undefined) query.provider = q.provider;
    if (q?.product !== undefined) query.product = q.product;
    if (q?.from !== undefined) query.from = q.from;
    if (q?.to !== undefined) query.to = q.to;
    return this.json(() => this.api["asset-prices"].$get({ query } as never));
  }
  getInvestmentOverview(): Promise<InvestmentOverview> {
    return this.json(() => this.api["investment-overview"].$get());
  }
  getInvestmentSeries(range: InvestmentSeriesRange): Promise<InvestmentSeries> {
    return this.json(() =>
      this.api["investment-series"].$get({ query: { range } } as never),
    );
  }
}
