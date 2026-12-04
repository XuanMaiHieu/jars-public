import {
  type DataService,
  type JarsDb,
  LocalDataService,
  type LocalDataServiceOptions,
  type SyncStatus,
} from "@jars/core";

export interface SyncHooks {
  /** Called after every successful local write (debounced by the controller). */
  onWrite(): void;
  /** Network state for the UI (A-06 / A-08). */
  getOnline(): boolean;
}

/** `SyncStatus` plus the network state; the extra field is optional for consumers of `DataService`. */
export type SyncStatusWithOnline = SyncStatus & { online: boolean };

/**
 * Every `DataService` method, classified. `satisfies Record<keyof
 * DataService, …>` makes a new method a type error until it is classified
 * here, so a write can never silently skip the sync trigger.
 * `syncNow` runs the sync itself, so it is not a "write" that schedules one.
 */
export const DATA_SERVICE_METHOD_KIND = {
  listTransactions: "read",
  getMonthSummary: "read",
  createTransaction: "write",
  updateTransaction: "write",
  deleteTransaction: "write",
  restoreTransaction: "write",
  searchTransactions: "read",
  listCategories: "read",
  createCategory: "write",
  updateCategory: "write",
  deleteCategory: "write",
  getCategoryUsage: "read",
  getStats: "read",
  listCheckpoints: "read",
  createCheckpoint: "write",
  updateCheckpoint: "write",
  deleteCheckpoint: "write",
  getBalance: "read",
  listBudgets: "read",
  getBudget: "read",
  createBudget: "write",
  updateBudget: "write",
  deleteBudget: "write",
  restoreBudget: "write",
  reorderBudgets: "write",
  suggestBudgetAmount: "read",
  getUnbudgetedSpend: "read",
  listLoans: "read",
  getLoan: "read",
  createLoan: "write",
  updateLoan: "write",
  deleteLoan: "write",
  restoreLoan: "write",
  addLoanEntry: "write",
  updateLoanEntry: "write",
  deleteLoanEntry: "write",
  settleLoan: "write",
  listLoanEntries: "read",
  findLoanLikeTransactions: "read",
  convertTransactionsToLoans: "write",
  undoLoanConversion: "write",
  listJars: "read",
  getJar: "read",
  createJar: "write",
  updateJar: "write",
  deleteJar: "write",
  restoreJar: "write",
  reorderJars: "write",
  setCategoryJar: "write",
  setTransactionJar: "write",
  listIncomeRules: "read",
  saveIncomeRule: "write",
  deleteIncomeRule: "write",
  previewAllocation: "read",
  applyAllocation: "write",
  transferBetweenJars: "write",
  seedJars: "write",
  listUnallocatedIncome: "read",
  listJarBills: "read",
  createJarBill: "write",
  updateJarBill: "write",
  deleteJarBill: "write",
  markBillPaid: "write",
  skipBill: "write",
  unmarkBill: "write",
  billCandidates: "read",
  suggestBillForTransaction: "read",
  getTransactionBillMark: "read",
  skipGoalCycle: "write",
  unskipGoalCycle: "write",
  listInvestments: "read",
  getInvestment: "read",
  createInvestment: "write",
  updateInvestment: "write",
  deleteInvestment: "write",
  restoreInvestment: "write",
  addInvestmentEntry: "write",
  updateInvestmentEntry: "write",
  deleteInvestmentEntry: "write",
  restoreInvestmentEntry: "write",
  listInvestmentEntries: "read",
  listAssetPrices: "read",
  getInvestmentOverview: "read",
  getInvestmentSeries: "read",
  getSyncStatus: "read",
  syncNow: "read",
} as const satisfies Record<keyof DataService, "read" | "write">;

export const WRITE_METHODS = (
  Object.keys(DATA_SERVICE_METHOD_KIND) as (keyof DataService)[]
).filter((m) => DATA_SERVICE_METHOD_KIND[m] === "write");

type AsyncMethod = (...args: unknown[]) => Promise<unknown>;

/**
 * Replaces each method of `methods` on `target` with a wrapper that calls
 * `onWrite` after the original resolves (never after a rejection).
 */
export function wrapWrites(
  target: object,
  methods: readonly string[],
  onWrite: () => void,
): void {
  const t = target as Record<string, AsyncMethod>;
  for (const name of methods) {
    const original = t[name];
    if (typeof original !== "function") {
      throw new Error(`wrapWrites: ${name} is not a method`);
    }
    const bound = original.bind(target);
    t[name] = async (...args: unknown[]) => {
      const v = await bound(...args);
      onWrite();
      return v;
    };
  }
}

/**
 * Local `DataService` that tells the sync controller about writes and adds
 * `online` to the status. Every mutation goes through here, so no screen or
 * React Query hook needs to know about sync.
 */
export class SyncAwareDataService extends LocalDataService {
  private readonly hooks: SyncHooks;

  constructor(db: JarsDb, opts: LocalDataServiceOptions, hooks: SyncHooks) {
    super(db, opts);
    this.hooks = hooks;
    wrapWrites(this, WRITE_METHODS, () => this.hooks.onWrite());
  }

  override async getSyncStatus(): Promise<SyncStatusWithOnline> {
    return { ...(await super.getSyncStatus()), online: this.hooks.getOnline() };
  }
}
