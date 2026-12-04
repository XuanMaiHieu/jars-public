import { describe, expect, it, vi } from "vitest";
import {
  DATA_SERVICE_METHOD_KIND,
  WRITE_METHODS,
  wrapWrites,
} from "./sync-aware-data-service";

describe("DATA_SERVICE_METHOD_KIND", () => {
  it("classifies the budget / loan / restore writes as writes", () => {
    for (const m of [
      "restoreTransaction",
      "createBudget",
      "updateBudget",
      "deleteBudget",
      "restoreBudget",
      "reorderBudgets",
      "createLoan",
      "updateLoan",
      "deleteLoan",
      "restoreLoan",
      "addLoanEntry",
      "updateLoanEntry",
      "deleteLoanEntry",
      "settleLoan",
      "convertTransactionsToLoans",
      "undoLoanConversion",
    ] as const) {
      expect(DATA_SERVICE_METHOD_KIND[m]).toBe("write");
    }
  });

  it("keeps reads (and syncNow) out of the write list", () => {
    for (const m of [
      "listBudgets",
      "getBudget",
      "suggestBudgetAmount",
      "getUnbudgetedSpend",
      "listLoans",
      "listLoanEntries",
      "findLoanLikeTransactions",
      "getBalance",
      "syncNow",
    ] as const) {
      expect(WRITE_METHODS).not.toContain(m);
    }
  });
});

describe("wrapWrites", () => {
  function fake() {
    return {
      calls: [] as string[],
      async save(x: number) {
        this.calls.push(`save:${x}`);
        return x * 2;
      },
      async fail() {
        throw new Error("boom");
      },
      async read() {
        return "r";
      },
    };
  }

  it("calls onWrite after the original resolves, keeping result and `this`", async () => {
    const t = fake();
    const onWrite = vi.fn(() => {
      expect(t.calls).toEqual(["save:21"]);
    });
    wrapWrites(t, ["save", "fail"], onWrite);
    await expect(t.save(21)).resolves.toBe(42);
    expect(onWrite).toHaveBeenCalledTimes(1);
    await expect(t.read()).resolves.toBe("r");
    expect(onWrite).toHaveBeenCalledTimes(1);
  });

  it("does not call onWrite when the write rejects", async () => {
    const t = fake();
    const onWrite = vi.fn();
    wrapWrites(t, ["fail"], onWrite);
    await expect(t.fail()).rejects.toThrow("boom");
    expect(onWrite).not.toHaveBeenCalled();
  });

  it("refuses a name that is not a method", () => {
    expect(() => wrapWrites(fake(), ["nope"], () => {})).toThrow(/nope/);
  });
});
