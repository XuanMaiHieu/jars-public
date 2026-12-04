import type {
  BillCandidateView,
  BillPaidInput,
  BillSkipInput,
  GoalCycleMark,
  GoalCycleSkipInput,
  JarBill,
  JarBillInput,
  JarBillMark,
  JarBillPatch,
  TransactionBillSuggestion,
} from "@jars/core";
import type { AppType } from "@jars/server";
import type { hc } from "hono/client";
import type { RpcResponse } from "./errors";

export type ApiClient = ReturnType<typeof hc<AppType>>["api"];

export interface RpcTransport {
  api: ApiClient;
  json<T>(call: () => Promise<RpcResponse>): Promise<T>;
  send(call: () => Promise<RpcResponse>): Promise<RpcResponse>;
}

/** Bộ phương thức HTTP cho khoản cố định (PRD-07) và kỳ mục tiêu (PRD-08). */
export function createHttpJarPlans(t: RpcTransport) {
  return {
    listJarBills(jarId?: string): Promise<JarBill[]> {
      return t.json(() =>
        t.api["jar-bills"].$get({
          query: jarId !== undefined ? { jarId } : {},
        } as never),
      );
    },
    createJarBill(input: JarBillInput): Promise<JarBill> {
      return t.json(() => t.api["jar-bills"].$post({ json: input } as never));
    },
    updateJarBill(id: string, patch: JarBillPatch): Promise<JarBill> {
      return t.json(() =>
        t.api["jar-bills"][":id"].$patch({
          param: { id },
          json: patch,
        } as never),
      );
    },
    async deleteJarBill(id: string): Promise<void> {
      await t.send(() => t.api["jar-bills"][":id"].$delete({ param: { id } }));
    },
    markBillPaid(input: BillPaidInput): Promise<JarBillMark> {
      return t.json(() =>
        t.api["jar-bill-marks"].paid.$post({ json: input } as never),
      );
    },
    skipBill(input: BillSkipInput): Promise<JarBillMark> {
      return t.json(() =>
        t.api["jar-bill-marks"].skip.$post({ json: input } as never),
      );
    },
    async unmarkBill(markId: string): Promise<void> {
      await t.send(() =>
        t.api["jar-bill-marks"][":id"].$delete({ param: { id: markId } }),
      );
    },
    billCandidates(
      billId: string,
      month: string,
    ): Promise<BillCandidateView[]> {
      return t.json(() =>
        t.api["jar-bills"][":id"].candidates.$get({
          param: { id: billId },
          query: { month },
        } as never),
      );
    },
    suggestBillForTransaction(
      txId: string,
    ): Promise<TransactionBillSuggestion | null> {
      return t.json(() =>
        t.api.transactions[":id"]["bill-suggestion"].$get({
          param: { id: txId },
        }),
      );
    },
    getTransactionBillMark(txId: string): Promise<JarBillMark | null> {
      return t.json(() =>
        t.api.transactions[":id"]["bill-mark"].$get({
          param: { id: txId },
        }),
      );
    },
    skipGoalCycle(input: GoalCycleSkipInput): Promise<GoalCycleMark> {
      return t.json(() =>
        t.api.jars[":id"].cycles.skip.$post({
          param: { id: input.jarId },
          json: { cycleIndex: input.cycleIndex },
        } as never),
      );
    },
    async unskipGoalCycle(input: GoalCycleSkipInput): Promise<void> {
      await t.send(() =>
        t.api.jars[":id"].cycles.unskip.$post({
          param: { id: input.jarId },
          json: { cycleIndex: input.cycleIndex },
        } as never),
      );
    },
  };
}
