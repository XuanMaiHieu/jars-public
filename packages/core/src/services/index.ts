import type { JarsDb } from "../db";
import { createBudgetService } from "./budgets";
import { createCategoryService } from "./categories";
import { createCheckpointService } from "./checkpoints";
import type { ServiceContext } from "./context";
import { createInvestmentService } from "./investments";
import { createJarService } from "./jars";
import { createLoanService } from "./loans";
import { createSearchService } from "./search";
import { createStatsService } from "./stats";
import { createTransactionService } from "./transactions";

export { type BudgetService, createBudgetService } from "./budgets";
export { type CategoryService, createCategoryService } from "./categories";
export {
  type CheckpointService,
  createCheckpointService,
  createTxAggregate,
} from "./checkpoints";
export { createContext, type ServiceContext } from "./context";
export {
  createInvestmentService,
  type InvestmentService,
} from "./investments";
export { createJarService, type JarService } from "./jars";
export { createLoanService, type LoanService } from "./loans";
export { createSearchService, type SearchService } from "./search";
export { createStatsService, type StatsService } from "./stats";
export {
  createTransactionService,
  type TransactionListItem,
  type TransactionService,
} from "./transactions";

export function createServices(db: JarsDb, ctx: ServiceContext) {
  return {
    transactions: createTransactionService(db, ctx),
    categories: createCategoryService(db, ctx),
    stats: createStatsService(db, ctx),
    checkpoints: createCheckpointService(db, ctx),
    search: createSearchService(db, ctx),
    budgets: createBudgetService(db, ctx),
    loans: createLoanService(db, ctx),
    jars: createJarService(db, ctx),
    investments: createInvestmentService(db, ctx),
  };
}
