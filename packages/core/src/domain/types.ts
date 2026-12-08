import type {
  BudgetPeriod,
  BudgetRollover,
  BudgetScope,
  CategoryType,
  InvestmentAsset,
  InvestmentEntryKind,
  InvestmentProduct,
  InvestmentProvider,
  JarEntryKind,
  JarKind,
  JarStatus,
  LoanDirection,
  LoanEntryKind,
  RecordOrigin,
} from "@jars/db";
import type { StatsQuery, StatsResult } from "../stats/types";
import type { GoalCycleMark, JarBill, JarBillMark } from "./jar-plan-types";
import type {
  BillCandidateView,
  GoalCyclesView,
  JarBillsView,
  TransactionBillSuggestion,
} from "./jar-plan-views";
import type {
  AssetPriceInput,
  AssetPriceQuery,
  BudgetInput,
  BudgetPatch,
  BudgetSuggestQuery,
  CategoryInput,
  CategoryPatch,
  CheckpointInput,
  CheckpointPatch,
  IncomeRuleInput,
  IncomeRuleLine,
  InvestmentEntryInput,
  InvestmentEntryPatch,
  InvestmentInput,
  InvestmentPatch,
  InvestmentSeriesRange,
  JarAmountLine,
  JarDeleteInput,
  JarInput,
  JarPatch,
  JarTransferInput,
  LoanConversionInput,
  LoanEntryInput,
  LoanEntryPatch,
  LoanInput,
  LoanPatch,
  LoanSettleInput,
  PreviewAllocationQuery,
  TransactionInput,
  TransactionPatch,
} from "./schemas";
import type {
  BillPaidInput,
  BillSkipInput,
  GoalCycleSkipInput,
  JarBillInput,
  JarBillPatch,
} from "./schemas.jar-plans";

export type {
  AssetPriceInput,
  AssetPriceQuery,
  BudgetInput,
  BudgetPatch,
  BudgetPeriod,
  BudgetRollover,
  BudgetScope,
  BudgetSuggestQuery,
  CategoryInput,
  CategoryType,
  CheckpointInput,
  IncomeRuleInput,
  IncomeRuleLine,
  InvestmentAsset,
  InvestmentEntryInput,
  InvestmentEntryKind,
  InvestmentEntryPatch,
  InvestmentInput,
  InvestmentPatch,
  InvestmentProduct,
  InvestmentProvider,
  InvestmentSeriesRange,
  JarAmountLine,
  JarDeleteInput,
  JarEntryKind,
  JarInput,
  JarKind,
  JarPatch,
  JarStatus,
  JarTransferInput,
  LoanConversionInput,
  LoanDirection,
  LoanEntryInput,
  LoanEntryKind,
  LoanEntryPatch,
  LoanInput,
  LoanPatch,
  LoanSettleInput,
  PreviewAllocationQuery,
  TransactionInput,
};
export type Origin = RecordOrigin;

export interface Transaction {
  id: string;
  /** ISO 8601 with offset, e.g. 2026-11-14T08:56:00+07:00 */
  occurredAt: string;
  categoryId: string;
  /** Integer VND, > 0. Income/expense comes from the category type. */
  amount: number;
  note: string | null;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

/** A transaction plus its category's display fields (category may be soft-deleted, FR-12). */
export interface TransactionListItem extends Transaction {
  category: {
    name: string;
    type: CategoryType;
    icon: string | null;
    color: string | null;
  };
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string | null;
  color: string | null;
  sortOrder: number;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

export interface MonthSummary {
  /** Real income / expense of the month (transactions only, no checkpoints). */
  income: number;
  expense: number;
  /** income − expense of the month. */
  balance: number;
  // --- số dư (PRD-02 §2.1, ADR 17) ---
  /**
   * Balance just before 00:00 of day 1 (= previous month's `closing`).
   * null = no checkpoint before the month. When non-null:
   * opening + income − expense + adjustments = closing.
   */
  opening: number | null;
  /** Balance at 23:59:59 of the last day. null = no checkpoint before month end. */
  closing: number | null;
  /** Σ adjustment of the checkpoints inside the month (00:00 day 1 included). */
  adjustments: number;
  /** Month after the current one (Vietnam time): closing is a projection. */
  projected: boolean;
  /**
   * Checkpoint taken exactly at 00:00 of day 1, else null. With
   * `opening === null` it is the first checkpoint ever: the UI shows
   * "Đầu tháng · chốt 01/11" with its amount.
   */
  startCheckpoint: { at: string; amount: number } | null;
  /**
   * Net balance effect of the loan entries inside the month (PRD-05 §2):
   * − lent + repaid to me + borrowed − repaid by me. Not part of income /
   * expense. opening + income − expense + adjustments + loanNet + investNet
   * = closing.
   */
  loanNet: number;
  /**
   * Net cash effect of the investment entries inside the month (PRD-06 §4):
   * Σ sell amounts − Σ buy amounts (buying gold lowers the cash balance).
   * Not part of income / expense / stats.
   */
  investNet: number;
}

/** A "Chốt số dư": real money counted at `at` (PRD-02 §2.2). */
export interface Checkpoint {
  id: string;
  /** ISO 8601 `+07:00`. */
  at: string;
  /** Integer VND, may be negative. */
  amount: number;
  note: string | null;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

export interface CheckpointListItem extends Checkpoint {
  /** amount − balance just before `at`; null for the first checkpoint. */
  adjustment: number | null;
}

export interface BalanceInfo {
  /** null = no checkpoint at or before the instant. */
  balance: number | null;
  /** The checkpoint the balance starts from. */
  checkpoint: Checkpoint | null;
}

/** One row of the `sync_log` sheet tab (sync-protocol §2). */
export interface SyncLogEntry {
  at: string;
  origin: Origin;
  deviceId: string;
  pulled: number;
  pushed: number;
  conflicts: number;
  durationMs: number;
  status: "ok" | "error";
  error: string | null;
}

export interface SyncResult {
  ok: boolean;
  startedAt: string;
  pulled: number;
  pushed: number;
  conflicts: number;
  durationMs: number;
  /** Set when `ok` is false: a `SYNC_*` JarsErrorCode. */
  errorCode: string | null;
  error: string | null;
  /**
   * Set when no cycle ran (nothing was read or written): `backoff` = waiting
   * after a retryable error, `halted` = stopped after a non-retryable error
   * until a manual (forced) run. `error` explains it in Vietnamese.
   */
  skipped?: "backoff" | "halted";
}

export interface SyncStatus {
  configured: boolean;
  running: boolean;
  lastSyncAt: string | null;
  lastResult: SyncResult | null;
  recentLogs: SyncLogEntry[];
  /** Automatic runs wait until then after a retryable error (ISO), else null. */
  nextAllowedAt?: string | null;
  /** Non-retryable error (Vietnamese): automatic runs stop until a manual run succeeds. */
  blockedReason?: string | null;
  /**
   * Conflicts of the latest cycle that read the sheet, per reason (e.g. a
   * hand-typed row = MALFORMED_REMOTE_ROW). Not logged to `sync_log` on
   * their own, so this is where they stay visible.
   */
  conflicts?: SyncConflictCount[];
}

export interface SyncConflictCount {
  reason: string;
  count: number;
}

/** Live (not soft-deleted) transactions of one category, all time. */
export interface CategoryUsage {
  categoryId: string;
  count: number;
}

// ── Ngân sách (PRD-04, ADR 18) ──
export interface Budget {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  period: BudgetPeriod;
  scope: BudgetScope;
  /** Sorted uuids. Empty only with scope `all`. */
  categoryIds: string[];
  /** `YYYY-MM-DD`: the first period is the one containing this day. */
  startDate: string;
  /** `YYYY-MM-DD` or null; required for `custom`. */
  endDate: string | null;
  rollover: BudgetRollover;
  alertPct: number;
  sortOrder: number;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

/** One period of a budget, Vietnam time. */
export interface BudgetPeriodRange {
  /** e.g. `2026-11`, `2026-W47`, `2026`, `custom`. */
  key: string;
  /** ISO `+07:00`, inclusive. */
  start: string;
  /** ISO `+07:00`, exclusive. */
  end: string;
  /** `YYYY-MM-DD` of the first and last (inclusive) day. */
  firstDay: string;
  lastDay: string;
}

export type BudgetStatus =
  | "ok"
  | "watch"
  | "warn"
  | "over"
  | "ended"
  | "inactive";

/** A budget evaluated at an anchor day (PRD-04 §4). Money is integer VND. */
export interface BudgetView extends Budget {
  /**
   * Period containing the anchor. After `endDate` (status `ended`) it is the
   * LAST period, with its real spent / available ("Đã chi 4,6tr / 5tr");
   * pace fields are then null. null only before the first period.
   */
  current: BudgetPeriodRange | null;
  /** Limit of the period from `budget_amounts`; null = no limit set yet. */
  base: number | null;
  /** Rollover from the previous period (may be negative with `both`). */
  carryIn: number;
  /** base + carryIn; null when base is null. */
  available: number | null;
  spent: number;
  /** available − spent (may be negative); null when available is null. */
  remaining: number | null;
  /** spent / available × 100, not rounded; null when available is null or ≤ 0. */
  pct: number | null;
  /** Current period only: available × elapsed ("should have spent by now"). */
  expected: number | null;
  /** spent / expected. */
  pace: number | null;
  /** max(0, remaining) / daysLeft, rounded down to whole VND. */
  perDay: number | null;
  /** spent / elapsed when elapsed ≥ 0.2, rounded; else null. */
  projected: number | null;
  /** Days left including today; null outside the current period. */
  daysLeft: number | null;
  status: BudgetStatus;
}

export interface BudgetHistoryItem {
  period: BudgetPeriodRange;
  available: number | null;
  spent: number;
}

export interface BudgetDetail extends BudgetView {
  /** Up to 6 periods ending with the anchor's, oldest first. */
  history: BudgetHistoryItem[];
  /** Every day of the anchor's period, cumulative spend (future days: null). */
  daily: { date: string; spent: number; cumulative: number | null }[];
  /** Spend per category in the anchor's period, largest first. */
  categories: { categoryId: string; amount: number }[];
  /** Expense categories counted by the scope (incl. soft-deleted), for "Giao dịch trong kỳ". */
  resolvedCategoryIds: string[];
  /** Limit history, oldest first. */
  amounts: { effectiveFrom: string; amount: number }[];
}

export interface UnbudgetedSpend {
  /** Expense of the anchor's month in categories no live budget counts. */
  amount: number;
  categories: { categoryId: string; amount: number }[];
}

// ── Mượn · nợ (PRD-05, ADR 19) ──
export interface Loan {
  id: string;
  direction: LoanDirection;
  person: string;
  note: string | null;
  /** `YYYY-MM-DD` or null. */
  dueDate: string | null;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

export interface LoanEntry {
  id: string;
  loanId: string;
  kind: LoanEntryKind;
  /** Integer VND, > 0. */
  amount: number;
  /** ISO `+07:00`. */
  occurredAt: string;
  note: string | null;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

/** `due_soon` = due within 3 days (today included); `settled` = outstanding 0. */
export type LoanStatus = "open" | "due_soon" | "overdue" | "settled";

export interface LoanView extends Loan {
  principal: number;
  repaid: number;
  forgiven: number;
  /**
   * principal − repaid − forgiven. Local writes keep it ≥ 0 (VALIDATION);
   * rows synced from another device may disagree → clamped to 0 here.
   */
  outstanding: number;
  status: LoanStatus;
  /** Days until due (negative = overdue); null without due date or when settled. */
  daysToDue: number | null;
  /** occurredAt of the first / latest live entry. */
  firstAt: string | null;
  lastAt: string | null;
  entryCount: number;
}

export interface LoanDetail extends LoanView {
  /** Live entries, newest first. */
  entries: LoanEntry[];
}

/** A loan entry for the month list (shown between transactions, not counted in Thu/Chi). */
export interface LoanEntryListItem extends LoanEntry {
  loan: { person: string; direction: LoanDirection };
  /** Balance effect: + money in, − money out, 0 for `forgive`. */
  balanceEffect: number;
}

/** An expense that looks like a loan (note mentions "mượn" / "cho vay"), PRD-05 §4. */
export interface LoanLikeTransaction {
  transaction: TransactionListItem;
  /** Person parsed from the note (e.g. "Chị A"), null if none. */
  person: string | null;
  /** From "hẹn trả dd/mm[/yyyy]" in the note, else null. */
  dueDate: string | null;
}

/** What `convertTransactionsToLoans` did, enough to undo it. */
export interface LoanConversionResult {
  transactionIds: string[];
  entryIds: string[];
  /** Loans created by the conversion (existing open loans were reused). */
  createdLoanIds: string[];
}

// ── Hũ (PRD-04 v2, ADR 20). Money is integer VND everywhere. ──
export interface Jar {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  kind: JarKind;
  /** Goals only: the jar it was split from (Hưởng thụ / Quà & Lễ / Sức khỏe / Tăng trưởng); null if that jar was deleted. */
  parentId: string | null;
  /** `YYYY-MM-DD`: expenses before this day are not counted in the jar. */
  startDate: string;
  /** Goals only (else null). */
  target: number | null;
  /** Goals only, `YYYY-MM-DD` (else null). */
  deadline: string | null;
  /** Goals only: share (basis points) of each formula feed of the parent (else null). */
  feedBps: number | null;
  /** Goals only: maximum received each Vietnam calendar month (else null). */
  feedMonthly?: number | null;
  /** Goals only: recurring every N months, 1–36 (PRD-08 §2.2); null = once. */
  renewMonths?: number | null;
  /** Goals only: anchor `YYYY-MM-DD` of the cycle schedule; null = `startDate` (PRD-08 §2.3). Set by the service, never by input. */
  cycleStart?: string | null;
  /** Spend jars only: optional monthly spending limit (outside fixed bills), integer VND > 0. */
  monthlyLimit?: number | null;
  status: JarStatus;
  sortOrder: number;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

/** An expense category's jar (one live row per category). */
export interface JarCategory {
  id: string;
  categoryId: string;
  jarId: string;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

/** One transaction counted in another jar than its category's (§4.5). */
export interface JarOverride {
  id: string;
  transactionId: string;
  jarId: string;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

/** A jar ledger row (§4.3): every movement that is not an expense. */
export interface JarEntry {
  id: string;
  jarId: string;
  kind: JarEntryKind;
  /** Signed, ≠ 0: effect on THIS jar's balance (transfer out / release < 0). */
  amount: number;
  /** ISO `+07:00`. */
  occurredAt: string;
  /** `allocate` only: the income transaction. */
  sourceTxId: string | null;
  /** `transfer` only: shared by the −X and +X rows. */
  transferGroup: string | null;
  note: string | null;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

export interface IncomeRule {
  id: string;
  name: string;
  /** Sorted income category uuids; `[]` = default rule for income categories no rule names. */
  categoryIds: string[];
  /** Priority order; exactly one `remainder`. */
  lines: IncomeRuleLine[];
  autoApply: boolean;
  sortOrder: number;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

export interface JarGoalProgress {
  target: number;
  /** max(0, target − balance). */
  remaining: number;
  /** balance / target × 100, not rounded, ≥ 0 (may exceed 100). */
  pct: number;
  /** Days from today (VN) to `deadline`; negative = late. */
  daysToDeadline: number;
  /** Fixed goals only: live allocate entries received in the current VN month. */
  monthReceived?: number | null;
  /** Fixed goals only: monthly cap in VND. */
  feedMonthly?: number | null;
  /** Tổng hợp kỳ và trạng thái hiệu lực (PRD-08 §2.5–§2.6). */
  cycles?: GoalCyclesView;
}

export type JarMonthlyLimitStatus = "ok" | "warn" | "over";

export interface JarMonthlyLimitView {
  month: string;
  limit: number;
  /** Chi trong tháng tính vào giới hạn (= monthSpent - billExcluded, đã gồm billOverpay). */
  spent: number;
  /** Tiền khoản cố định được trừ khỏi giới hạn tháng này. */
  billExcluded: number;
  /** Phần chi vượt kế hoạch khoản cố định đã cộng vào `spent`. */
  billOverpay: number;
  /** limit - spent (âm khi vượt giới hạn). */
  remaining: number;
  /** Tiền rảnh hiện có trong hũ (= balance - reserved). */
  freeBalance: number;
  /** Thực tế có thể chi thêm mà không vượt giới hạn và không chạm khoản cố định (= min(remaining, freeBalance)). */
  spendableNow: number;
  /** spent / limit * 100 (>= 0, có thể > 100). */
  pct: number;
  /** Số ngày còn lại trong tháng (gồm hôm nay) nếu đang xem tháng hiện tại; null nếu tháng cũ; tổng ngày nếu tháng tương lai. */
  daysLeft: number | null;
  /** Gợi ý chi/ngày = floor(max(0, remaining) / daysLeft); null nếu daysLeft == null. */
  perDay: number | null;
  status: JarMonthlyLimitStatus;
}

export interface JarsMonthlyLimitSummary {
  month: string;
  jarCount: number;
  totalLimit: number;
  totalSpent: number;
  totalRemaining: number;
  pct: number;
  status: JarMonthlyLimitStatus;
}

/** A jar evaluated for a month (default: current month, Vietnam time). */
export interface JarView extends Jar {
  /**
   * Σ live entries + `loanNet` − Σ expenses counted in the jar (effective
   * jar = override ?? category jar) on/after `startDate`, up to now. May be
   * negative.
   */
  balance: number;
  /** Σ `allocate` and `transfer` entries with amount > 0 inside the month (incl. goal feeds for parent; excludes `seed`). */
  monthIn: number;
  /** Expenses counted in the jar inside the month. */
  monthSpent: number;
  /** Tổng chi thực tế đã tính vào hũ từ `startDate` đến hiện tại. */
  totalSpent?: number;
  /** Tổng tiền đã nạp / nhận vào hũ từ `startDate` đến hiện tại. */
  totalIn?: number;
  /** monthSpent + Σ |entries < 0| inside the month (chi + chuyển ra/trả về). */
  monthOut: number;
  /**
   * Loans (PRD-05 `loanNet`, all time) counted in this jar: only the first
   * live `saving` jar by sort_order (Tăng trưởng, §8 #7); 0 for the others.
   */
  loanNet: number;
  /**
   * Investments (PRD-06 `investNet` = Σ sell − Σ buy, since the jar's
   * `startDate`) counted in this jar: only the first live `saving` jar by
   * sort_order (Tăng trưởng, like `loanNet`); 0 for the others.
   */
  investNet: number;
  /** Goals split from this jar, by sort_order (empty for goals themselves). */
  children: JarView[];
  /** Goals only, else null. */
  progress: JarGoalProgress | null;
  /** Spend jars with active/late-mark bills in current VN month (PRD-07 §4). */
  bills?: JarBillsView | null;
  /** Spend jars with monthlyLimit configured (ADR 27). */
  monthlyLimitStatus?: JarMonthlyLimitView | null;
}

/** Expense the month could not put in any jar (category without jar, §4.5). */
export interface UncategorizedSpend {
  amount: number;
  count: number;
  categories: { categoryId: string; amount: number }[];
}

/** The Hũ tab (§6): Chưa chia + jars. */
export interface JarsOverview {
  /** `YYYY-MM` the month figures are for. */
  month: string;
  /** Real balance now (PRD-02, incl. loans); null = no checkpoint yet. */
  balance: number | null;
  /** balance − Σ top-level + goal jar balances (may be negative); null when balance is null. */
  unallocated: number | null;
  /** Top-level jars by sort_order; goals are nested in `children`. Closed jars left out. */
  jars: JarView[];
  /** Closed goals, most recently updated first (ADR 26). */
  closedGoals?: JarView[];
  uncategorizedSpend: UncategorizedSpend;
  /** Count of `listUnallocatedIncome()`. */
  pendingIncome: number;
  /** Aggregate monthly limit across spend jars that have `monthlyLimit` set (ADR 27). */
  monthlyLimitSummary?: JarsMonthlyLimitSummary | null;
}

/** An expense counted in a jar, for the jar detail. */
export interface JarTransactionItem extends TransactionListItem {
  /** Counted here through `jar_overrides`, not through its category. */
  overridden: boolean;
}

export interface JarEntryPeer {
  jarId: string;
  amount: number;
  jarName?: string;
  jarIcon?: string | null;
  jarColor?: string | null;
}

export interface JarDetail extends JarView {
  /** Live expense categories of the jar. */
  categoryIds: string[];
  /** Live ledger entries inside the month, newest first. */
  entries: JarEntry[];
  /** Các bút toán đối ứng theo `entry.id` (transfer cùng nhóm, allocate cùng nguồn thu, seed cùng đợt). */
  entryPeers: Record<string, JarEntryPeer[]>;
  /** Expenses counted in the jar inside the month, newest first. */
  transactions: JarTransactionItem[];
  /** Balance at the end of each of the 12 months ending with `month`, oldest first. */
  history: { month: string; balance: number }[];
}

/** Goal input passed to `allocateIncome`, with `monthReceived` and `balance` scoped to the income being split. */
export interface AllocationGoalInput {
  jarId: string;
  parentId: string;
  /** Exactly one of percent or monthly fixed cap is present. */
  feedBps: number | null;
  feedMonthly?: number | null;
  /** Already received by this goal in the VN month of this income. */
  monthReceived?: number;
  /** Used to order fixed goals: deadline then sort order. */
  deadline?: string | undefined;
  sortOrder?: number;
  /** VND nguyên > 0. */
  target: number;
  /** Số dư hiện tại của hũ mục tiêu (VND nguyên, có thể âm hoặc >= target). */
  balance: number;
  /** Phần còn thiếu tính sẵn từ `goalRoom` (PRD-08 §2.5); mặc định `max(0, target - balance)`. */
  room?: number;
  /** Mặc định "active". Chỉ "closed" ngừng nhận; "reached" cũ đọc như chưa đóng. */
  status?: JarStatus;
}

/** The split of one income (sheet "Chia 15.000.000", §5.2). */
export interface AllocationPreview {
  /** Set when previewing an existing income. */
  txId?: string;
  amount: number;
  /** Rule used (category rule, else default rule); null = no rule → nothing to split (§8 #13). */
  ruleId: string | null;
  /**
   * One line per rule line plus one per goal fed from a parent (step 4),
   * zero amounts kept. Σ amount = `amount` (empty when ruleId is null).
   */
  lines: { jarId: string; amount: number }[];
  /** Fixed lines that got less than asked (income too small, §8 #1). */
  shortfalls: { jarId: string; missing: number }[];
  /**
   * Jar ids in the matched rule that were skipped because the jar was deleted
   * or closed, so the UI can warn instead of `applyAllocation` failing with NOT_FOUND.
   */
  skippedJarIds?: string[];
  /**
   * Active goal inputs as evaluated by core for this income: `monthReceived`
   * uses the income's VN month and both `monthReceived` and `balance` exclude
   * existing `allocate` entries of this `txId`. Used by client interactive
   * override recomputation so client and core share one source of truth.
   */
  goalInputs: AllocationGoalInput[];
}

/** An income waiting for "Chia" (§5.2 "Để sau"). */
export interface UnallocatedIncome {
  transaction: TransactionListItem;
  ruleId: string;
}

export interface JarTransferResult {
  transferGroup: string;
  /** [−amount on `fromJarId`, +amount on `toJarId`]. */
  entries: JarEntry[];
}

// ── Đầu tư (PRD-06, ADR 21). Money: integer VND; quantity: thousandths of a chỉ. ──
export interface Investment {
  id: string;
  asset: InvestmentAsset;
  product: InvestmentProduct;
  /** The shop whose prices value this position (never another shop's). */
  provider: InvestmentProvider;
  name: string;
  note: string | null;
  sortOrder: number;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

export interface InvestmentEntry {
  id: string;
  investmentId: string;
  kind: InvestmentEntryKind;
  /** Thousandths of a chỉ, > 0 (1 chỉ = 1000, 1 lượng = 10000). */
  qtyMilli: number;
  /** Integer VND > 0: paid (buy, fees included) or received (sell). */
  amount: number;
  /** ISO `+07:00`. */
  occurredAt: string;
  note: string | null;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

/** End-of-day price of a product at a shop (one row per day, ADR 21). */
export interface AssetPrice {
  /** `assetPriceId(provider, product, date)`. */
  id: string;
  provider: InvestmentProvider;
  product: InvestmentProduct;
  /** `YYYY-MM-DD` Vietnam time. */
  date: string;
  /** "Giá mua vào": VND per chỉ the shop pays back (used for valuation). */
  buy: number;
  /** "Giá bán ra": VND per chỉ the shop sells at. */
  sell: number;
  /** ISO instant of the fetch that wrote this row. */
  fetchedAt: string;
  updatedAt: string;
  deletedAt: string | null;
  origin: Origin;
}

/** The price a position is valued with. */
export interface InvestmentPrice {
  date: string;
  buy: number;
  sell: number;
  fetchedAt: string;
  /** Fetched more than 24 h ago (PRD-06 §8 #4: "Giá ngày 28/11" warning). */
  stale: boolean;
}

/** A position evaluated now (PRD-06 §3). */
export interface InvestmentView extends Investment {
  /** Σ buy − Σ sell quantities (≥ 0 for local writes; clamped to 0 for display). */
  heldMilli: number;
  /** Weighted-average cost of what is held (VND). 0 when nothing is held. */
  cost: number;
  /** cost per chỉ = round(cost × 1000 / heldMilli); null when nothing is held. */
  avgCostPerChi: number | null;
  /** Cost per quoted unit: chỉ for gold, lượng for silver. */
  avgCostPerUnit: number | null;
  /** Σ over sells of (amount − cost share of the sold quantity). */
  realizedPnl: number;
  /** Σ buy amounts / Σ sell amounts. */
  totalBought: number;
  totalSold: number;
  /** totalSold − totalBought: this position's effect on the cash balance. */
  investNet: number;
  /** Latest price of THIS shop + product (no mixing shops); null = none yet. */
  price: InvestmentPrice | null;
  /** No price at all for this shop + product (PRD-06 §8 #3). */
  noPrice: boolean;
  /** heldMilli × price.buy (rounded), or `cost` when `noPrice`. */
  value: number;
  /** value − cost; null when `noPrice` (never 0 for "unknown"). */
  unrealizedPnl: number | null;
  /** unrealizedPnl / cost × 100, not rounded; null when noPrice or cost = 0. */
  unrealizedPct: number | null;
  /**
   * "Hôm nay" change caused by the price: heldMilli × (buy price of today −
   * buy price of yesterday), each = latest price on or before that day.
   * null when either price is missing.
   */
  todayChange: number | null;
  entryCount: number;
  /** occurredAt of the first / latest live entry. */
  firstAt: string | null;
  lastAt: string | null;
}

export interface InvestmentDetail extends InvestmentView {
  /** Live entries, newest first. */
  entries: InvestmentEntry[];
}

/** An investment entry with its position, e.g. for a month or jar list. */
export interface InvestmentEntryListItem extends InvestmentEntry {
  investment: {
    name: string;
    product: InvestmentProduct;
    provider: InvestmentProvider;
  };
  /** Cash effect: − amount for a buy, + amount for a sell. */
  balanceEffect: number;
}

/** The Đầu tư tab header + table (PRD-06 §6). */
export interface InvestmentOverview {
  /** `YYYY-MM-DD` Vietnam time the figures are for. */
  today: string;
  /** Cash balance now (PRD-02, incl. loans and investNet); null = no checkpoint yet. */
  cash: number | null;
  /** Σ position values. */
  investValue: number;
  goldValue?: number;
  silverValue?: number;
  /** Σ position costs. */
  cost: number;
  /** Σ unrealizedPnl of the priced positions; null when none is priced. */
  unrealizedPnl: number | null;
  realizedPnl: number;
  /** cash + investValue; null when cash is null. */
  totalAssets: number | null;
  /** Σ non-null `todayChange`; null when every position's is null. */
  todayChange: number | null;
  /** Live positions by sort_order (fully sold ones included). */
  positions: InvestmentView[];
}

export interface InvestmentSeriesPoint {
  /** `YYYY-MM-DD` Vietnam time; values are at the end of that day. */
  date: string;
  /** Cash balance; null before the first checkpoint. */
  cash: number | null;
  /**
   * Σ held that day × that shop's buy price at the end of that day (latest
   * price on or before the day); a position with no price yet counts at cost.
   */
  invest: number;
  goldValue?: number;
  silverValue?: number;
  /** cash + invest; null when cash is null. */
  total: number | null;
}

export interface InvestmentSeries {
  range: InvestmentSeriesRange;
  /** First / last day (inclusive). */
  from: string;
  to: string;
  /** One point per day, oldest first. */
  points: InvestmentSeriesPoint[];
}

export interface DataService {
  // giao dịch
  listTransactions(q: {
    month: string /* 'YYYY-MM' */;
  }): Promise<TransactionListItem[]>;
  getMonthSummary(month: string): Promise<MonthSummary>;
  createTransaction(input: TransactionInput): Promise<Transaction>;
  updateTransaction(id: string, patch: TransactionPatch): Promise<Transaction>;
  deleteTransaction(id: string): Promise<void>;
  /**
   * Undo of `deleteTransaction`: same id, `deleted_at = null`, new `updated_at`.
   * Already live → returned unchanged. Unknown id → NOT_FOUND. A soft-deleted
   * category does NOT block the restore (FR-12).
   */
  restoreTransaction(id: string): Promise<Transaction>;
  /** Tìm giao dịch theo chữ + bộ lọc, có phân trang (PRD-03 §3). */
  searchTransactions(q: SearchQuery): Promise<SearchResult>;
  // danh mục
  listCategories(opts?: { includeDeleted?: boolean }): Promise<Category[]>;
  createCategory(input: CategoryInput): Promise<Category>;
  updateCategory(id: string, patch: CategoryPatch): Promise<Category>;
  deleteCategory(id: string): Promise<void>;
  /** Count of live transactions per category (only categories with count > 0). */
  getCategoryUsage(): Promise<CategoryUsage[]>;
  // thống kê
  getStats(q: StatsQuery): Promise<StatsResult>;
  // số dư (PRD-02 §2, ADR 17)
  /** Live checkpoints, newest first; `month` = only those inside `YYYY-MM`. */
  listCheckpoints(q?: { month?: string }): Promise<CheckpointListItem[]>;
  createCheckpoint(input: CheckpointInput): Promise<Checkpoint>;
  updateCheckpoint(id: string, patch: CheckpointPatch): Promise<Checkpoint>;
  deleteCheckpoint(id: string): Promise<void>;
  /** Balance at `at` (ISO, default now). */
  getBalance(at?: string): Promise<BalanceInfo>;
  // ngân sách (PRD-04 §4.6)
  /** Live budgets by sort_order, evaluated at `anchor` (`YYYY-MM-DD`, default today). */
  listBudgets(q?: { anchor?: string }): Promise<BudgetView[]>;
  getBudget(id: string, q?: { anchor?: string }): Promise<BudgetDetail>;
  /** Creates the budget and its first `budget_amounts` row (effective from the first period). */
  createBudget(input: BudgetInput): Promise<Budget>;
  updateBudget(id: string, patch: BudgetPatch): Promise<Budget>;
  /** Soft-deletes the budget and all its `budget_amounts`. */
  deleteBudget(id: string): Promise<void>;
  /**
   * Undo of `deleteBudget`: restores the budget and the `budget_amounts`
   * whose `deleted_at` equals the budget's (rows deleted earlier stay deleted).
   */
  restoreBudget(id: string): Promise<Budget>;
  /** `sort_order` = index in `ids`; unknown ids → NOT_FOUND. */
  reorderBudgets(ids: string[]): Promise<void>;
  /** Median spend of recent full periods, rounded up to 50.000; null without data. */
  suggestBudgetAmount(q: BudgetSuggestQuery): Promise<number | null>;
  getUnbudgetedSpend(q?: { anchor?: string }): Promise<UnbudgetedSpend>;
  // mượn · nợ (PRD-05)
  /**
   * Live loans: open first (by due date, then latest entry), settled last.
   * Person suggestions in the create form come from here (distinct `person`).
   */
  listLoans(): Promise<LoanView[]>;
  getLoan(id: string): Promise<LoanDetail>;
  createLoan(input: LoanInput): Promise<LoanDetail>;
  updateLoan(id: string, patch: LoanPatch): Promise<Loan>;
  /** Soft-deletes the loan and its entries. */
  deleteLoan(id: string): Promise<void>;
  /** Restores the loan and the entries whose `deleted_at` equals the loan's. */
  restoreLoan(id: string): Promise<LoanDetail>;
  /** Repayment above the outstanding → VALIDATION. */
  addLoanEntry(loanId: string, input: LoanEntryInput): Promise<LoanDetail>;
  /** Edit amount / date / note of one entry; outstanding < 0 → VALIDATION. */
  updateLoanEntry(entryId: string, patch: LoanEntryPatch): Promise<LoanDetail>;
  /** Deleting a principal that leaves outstanding < 0 → VALIDATION. */
  deleteLoanEntry(entryId: string): Promise<LoanDetail>;
  settleLoan(id: string, input: LoanSettleInput): Promise<LoanDetail>;
  /** Loan entries of `YYYY-MM` for the month list, newest first. */
  listLoanEntries(q: { month: string }): Promise<LoanEntryListItem[]>;
  findLoanLikeTransactions(): Promise<LoanLikeTransaction[]>;
  convertTransactionsToLoans(
    input: LoanConversionInput,
  ): Promise<LoanConversionResult>;
  undoLoanConversion(result: LoanConversionResult): Promise<void>;
  // hũ (PRD-04 v2 §7, ADR 20)
  /** `month` = `YYYY-MM` for the month figures (default: current month). */
  listJars(q?: { month?: string }): Promise<JarsOverview>;
  getJar(id: string, q?: { month?: string }): Promise<JarDetail>;
  createJar(input: JarInput): Promise<Jar>;
  updateJar(id: string, patch: JarPatch): Promise<Jar>;
  /** Moves the balance and categories as `input` says, then soft-deletes the jar. */
  deleteJar(id: string, input?: JarDeleteInput): Promise<void>;
  /** Undo of `deleteJar`: restores the jar, its category links and reverses its balance move. */
  restoreJar(id: string): Promise<Jar>;
  /** `sort_order` = index in `ids`; unknown ids → NOT_FOUND. */
  reorderJars(ids: string[]): Promise<void>;
  /** Default jar of an expense category (all its transactions since `startDate`); null = unassign. */
  setCategoryJar(categoryId: string, jarId: string | null): Promise<void>;
  /** Override of one expense (§4.5); null clears it (back to the category's jar). */
  setTransactionJar(transactionId: string, jarId: string | null): Promise<void>;
  /** Live rules by sort_order. */
  listIncomeRules(): Promise<IncomeRule[]>;
  saveIncomeRule(input: IncomeRuleInput): Promise<IncomeRule>;
  deleteIncomeRule(id: string): Promise<void>;
  previewAllocation(q: PreviewAllocationQuery): Promise<AllocationPreview>;
  /** Writes the `allocate` entries of income `txId` (replacing a previous split). */
  applyAllocation(txId: string, lines: JarAmountLine[]): Promise<JarEntry[]>;
  transferBetweenJars(input: JarTransferInput): Promise<JarTransferResult>;
  /** `seed` entries from Chưa chia (first setup, §5.1). */
  seedJars(lines: JarAmountLine[]): Promise<JarEntry[]>;
  /**
   * Live incomes on/after the earliest live jar's `startDate` that have a
   * rule but no live `allocate` entry, newest first.
   */
  listUnallocatedIncome(): Promise<UnallocatedIncome[]>;
  // khoản cố định & kỳ mục tiêu (PRD-07, PRD-08, ADR 24–25)
  listJarBills(jarId?: string): Promise<JarBill[]>;
  createJarBill(input: JarBillInput): Promise<JarBill>;
  updateJarBill(id: string, patch: JarBillPatch): Promise<JarBill>;
  deleteJarBill(id: string): Promise<void>;
  markBillPaid(input: BillPaidInput): Promise<JarBillMark>;
  skipBill(input: BillSkipInput): Promise<JarBillMark>;
  unmarkBill(markId: string): Promise<void>;
  billCandidates(billId: string, month: string): Promise<BillCandidateView[]>;
  suggestBillForTransaction(
    txId: string,
  ): Promise<TransactionBillSuggestion | null>;
  getTransactionBillMark(txId: string): Promise<JarBillMark | null>;
  skipGoalCycle(input: GoalCycleSkipInput): Promise<GoalCycleMark>;
  unskipGoalCycle(input: GoalCycleSkipInput): Promise<void>;
  // đầu tư (PRD-06, ADR 21)
  /** Live positions by sort_order, evaluated now. */
  listInvestments(): Promise<InvestmentView[]>;
  getInvestment(id: string): Promise<InvestmentDetail>;
  /** Same live asset + product + provider already exists → VALIDATION. */
  createInvestment(input: InvestmentInput): Promise<InvestmentDetail>;
  updateInvestment(id: string, patch: InvestmentPatch): Promise<Investment>;
  /** Soft-deletes the position and its entries. */
  deleteInvestment(id: string): Promise<void>;
  /** Restores the position and the entries whose `deleted_at` equals its own. */
  restoreInvestment(id: string): Promise<InvestmentDetail>;
  /** Sell above the quantity held (now or at any later instant) → VALIDATION. */
  addInvestmentEntry(
    investmentId: string,
    input: InvestmentEntryInput,
  ): Promise<InvestmentDetail>;
  /** Held quantity negative at any instant after the change → VALIDATION. */
  updateInvestmentEntry(
    entryId: string,
    patch: InvestmentEntryPatch,
  ): Promise<InvestmentDetail>;
  /** Held quantity negative at any instant after the delete → VALIDATION. */
  deleteInvestmentEntry(entryId: string): Promise<InvestmentDetail>;
  /** Undo of `deleteInvestmentEntry` (same check). */
  restoreInvestmentEntry(entryId: string): Promise<InvestmentDetail>;
  /** Live entries of live positions inside `YYYY-MM`, newest first. */
  listInvestmentEntries(q: {
    month: string;
  }): Promise<InvestmentEntryListItem[]>;
  /** Live price rows, oldest day first. */
  listAssetPrices(q?: AssetPriceQuery): Promise<AssetPrice[]>;
  getInvestmentOverview(): Promise<InvestmentOverview>;
  getInvestmentSeries(range: InvestmentSeriesRange): Promise<InvestmentSeries>;
  // đồng bộ
  getSyncStatus(): Promise<SyncStatus>;
  syncNow(): Promise<SyncResult>;
}

// ── Tìm kiếm (PRD-03) ──
/**
 * Tìm giao dịch (PRD-03). Mọi trường đều tuỳ chọn và kết hợp bằng AND.
 * Không có trường nào → trả mọi giao dịch còn sống, mới nhất trước.
 */
export interface SearchQuery {
  /**
   * Chuỗi người dùng gõ. Tách theo khoảng trắng thành các từ; mỗi từ phải khớp
   * (AND). Khớp không phân biệt hoa/thường và dấu tiếng Việt (đ = d) trên
   * ghi chú + tên danh mục. Từ dạng số tiền ("50k", "1tr5", "120.000") còn
   * khớp khi bằng đúng số tiền của giao dịch (PRD-03 §3.2).
   */
  text?: string;
  type?: CategoryType;
  /** Rỗng/không có = mọi danh mục. */
  categoryIds?: string[];
  /** `YYYY-MM-DD` giờ VN, gồm cả ngày này. */
  from?: string;
  /** `YYYY-MM-DD` giờ VN, gồm cả ngày này. */
  to?: string;
  /** Số nguyên VND, gồm cả hai đầu. */
  minAmount?: number;
  maxAmount?: number;
  /** Mặc định 50, tối đa 200. */
  limit?: number;
  /** Mặc định 0. */
  offset?: number;
}

export interface SearchResult {
  /** Trang hiện tại, mới nhất trước (occurredAt desc, rồi id desc). */
  items: TransactionListItem[];
  /** Tổng số kết quả khớp (mọi trang). */
  total: number;
  /** Tổng tiền thu / chi của mọi kết quả khớp (mọi trang). */
  totals: { income: number; expense: number };
  /** offset + items.length < total */
  hasMore: boolean;
}
