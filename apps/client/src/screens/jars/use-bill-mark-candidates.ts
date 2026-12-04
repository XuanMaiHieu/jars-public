import type { JarBillItemView } from "@jars/core";
import { useBillCandidates } from "../../data/jar-plan-queries";
import { pickActiveBillCandidate } from "./jar-bill-mark-flow-logic";
import { billCandidateList, billMarkChoice } from "./jar-bill-mark-logic";
import type { useBillMarkSelection } from "./use-bill-mark-selection";

type Selection = ReturnType<typeof useBillMarkSelection>;

export function useBillMarkCandidates(
  item: JarBillItemView,
  currentMonth: string,
  selection: Selection,
) {
  const query = useBillCandidates(item.bill.id, selection.selectedMonth);
  const list = billCandidateList(query.data ?? []);
  const visible = selection.showAll ? list.all : list.firstThree;
  const activeCandidate = pickActiveBillCandidate(
    visible,
    selection.pickedTxId,
    selection.conflict,
  );
  const activeItem: JarBillItemView =
    selection.selectedMonth === item.month
      ? item
      : { ...item, month: selection.selectedMonth };
  const choice = activeCandidate
    ? billMarkChoice({
        item: activeItem,
        candidate: activeCandidate,
        currentMonth,
        confirmedTransfer: Boolean(activeCandidate.assignedBillId),
      })
    : null;
  return {
    isPending: query.isPending,
    visible,
    moreLabel: selection.showAll ? null : list.moreLabel,
    activeCandidate,
    activeItem,
    choice,
  };
}
