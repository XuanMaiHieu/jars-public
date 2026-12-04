import type { BillCandidateView, JarBillItemView } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useDataService } from "../../data/data-provider";
import { userMessage } from "../../data/errors";
import { invalidateJarQueries } from "../../data/query-keys";
import {
  billMarkToastMessage,
  executeMarkBillPaid,
} from "./jar-bill-mark-flow-logic";
import type { BillMarkChoice } from "./jar-bill-mark-logic";

type Params = {
  item: JarBillItemView;
  activeItem: JarBillItemView;
  candidate: BillCandidateView | null;
  choice: BillMarkChoice | null;
  currentMonth: string;
  onDone: () => void;
  onConflict: (candidate: BillCandidateView) => void;
};

export function useBillMarkSubmit(p: Params) {
  const { showToast } = useToast();
  const service = useDataService();
  const qc = useQueryClient();
  const [marking, setMarking] = useState(false);
  const submitMark = async () => {
    if (!p.candidate || !p.choice) return;
    setMarking(true);
    try {
      const outcome = await executeMarkBillPaid({
        service,
        item: p.activeItem,
        candidate: p.candidate,
        currentMonth: p.currentMonth,
        confirmedTransfer: p.choice.question !== null,
      });
      if (outcome.kind === "conflict")
        return p.onConflict(outcome.conflictCandidate);
      await invalidateJarQueries(qc);
      showToast({
        message: billMarkToastMessage({
          kind: "marked",
          billName: p.item.bill.name,
        }),
        tone: "success",
      });
      p.onDone();
    } catch (e) {
      showToast({ message: userMessage(e), tone: "error" });
    } finally {
      setMarking(false);
    }
  };
  return { marking, submitMark };
}
