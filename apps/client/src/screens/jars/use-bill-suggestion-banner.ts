import type { BillCandidateView, JarBill } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useDataService } from "../../data/data-provider";
import { userMessage } from "../../data/errors";
import { invalidateJarQueries } from "../../data/query-keys";
import {
  billMarkToastMessage,
  executeSuggestionMarkBill,
} from "./jar-bill-mark-flow-logic";
import type { BillMarkChoice } from "./jar-bill-mark-logic";
import {
  dismissBillSuggestion,
  type PendingBillSuggestionRequest,
} from "./pending-bill-suggestion-store";

interface SuggestionConflict {
  bill: JarBill;
  conflictCandidate: BillCandidateView;
  prompt: BillMarkChoice;
}

/** Luồng đánh dấu khoản cố định từ gợi ý sau khi lưu giao dịch chi. */
export function useBillSuggestionBanner(request: PendingBillSuggestionRequest) {
  const { showToast } = useToast();
  const service = useDataService();
  const qc = useQueryClient();
  const { suggestion, amount } = request;
  const [pickingOther, setPickingOther] = useState(false);
  const [conflict, setConflict] = useState<SuggestionConflict | null>(null);
  const [busy, setBusy] = useState(false);
  const mark = async (
    bill: JarBill,
    confirmedCandidate?: BillCandidateView,
  ) => {
    setBusy(true);
    try {
      const outcome = await executeSuggestionMarkBill({
        service,
        bill,
        month: suggestion.month,
        transactionId: suggestion.transactionId,
        amount,
        conflictCandidate: confirmedCandidate,
      });
      if (outcome.kind === "conflict") {
        setConflict({
          bill,
          conflictCandidate: outcome.conflictCandidate,
          prompt: outcome.prompt,
        });
        return;
      }
      await invalidateJarQueries(qc);
      showToast({
        message: billMarkToastMessage({ kind: "marked", billName: bill.name }),
        tone: "success",
      });
      dismissBillSuggestion();
    } catch (e) {
      showToast({ message: userMessage(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return {
    pickingOther,
    togglePickingOther: () => setPickingOther((v) => !v),
    conflict,
    busy,
    mark,
  };
}
