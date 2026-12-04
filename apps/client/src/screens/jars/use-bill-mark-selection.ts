import type { BillCandidateView, JarBillItemView } from "@jars/core";
import { useEffect, useState } from "react";

export function useBillMarkSelection(
  item: JarBillItemView,
  initialMonth?: string,
) {
  const [selectedMonth, setSelectedMonth] = useState(
    () => initialMonth ?? item.month,
  );
  const [showAll, setShowAll] = useState(false);
  const [pickedTxId, setPickedTxId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<BillCandidateView | null>(null);
  useEffect(() => {
    setSelectedMonth(initialMonth ?? item.month);
    setShowAll(false);
    setPickedTxId(null);
    setConflict(null);
  }, [initialMonth, item.month]);
  const selectMonth = (month: string) => {
    setSelectedMonth(month);
    setPickedTxId(null);
    setConflict(null);
  };
  const pickCandidate = (txId: string) => {
    setPickedTxId(txId);
    setConflict(null);
  };
  const setConflictCandidate = (candidate: BillCandidateView) => {
    setPickedTxId(candidate.transactionId);
    setConflict(candidate);
  };
  return {
    selectedMonth,
    selectMonth,
    showAll,
    setShowAll,
    pickedTxId,
    conflict,
    setConflictCandidate,
    pickCandidate,
  };
}
