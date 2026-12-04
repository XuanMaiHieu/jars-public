import type { JarBillItemView } from "@jars/core";
import { billMarkMonths, canSkipBill } from "./jar-bill-mark-logic";
import { useBillMarkCandidates } from "./use-bill-mark-candidates";
import { useBillMarkSelection } from "./use-bill-mark-selection";
import { useBillMarkSubmit } from "./use-bill-mark-submit";
import { useBillSkipMonth } from "./use-bill-skip-month";

/** State và luồng gọi API đánh dấu/bỏ qua cho một khoản cố định. */
export function useBillMarkBody(params: {
  item: JarBillItemView;
  currentMonth: string;
  initialMonth?: string | undefined;
  onDone: () => void;
}) {
  const { item, currentMonth, initialMonth, onDone } = params;
  const selection = useBillMarkSelection(item, initialMonth);
  const candidates = useBillMarkCandidates(item, currentMonth, selection);

  const mark = useBillMarkSubmit({
    item,
    activeItem: candidates.activeItem,
    candidate: candidates.activeCandidate,
    choice: candidates.choice,
    currentMonth,
    onDone,
    onConflict: selection.setConflictCandidate,
  });
  const skip = useBillSkipMonth({
    item,
    selectedMonth: selection.selectedMonth,
    onDone,
  });

  return {
    months: billMarkMonths(item, currentMonth),
    selectedMonth: selection.selectedMonth,
    selectMonth: selection.selectMonth,
    isPending: candidates.isPending,
    visible: candidates.visible,
    moreLabel: candidates.moreLabel,
    showAllCandidates: () => selection.setShowAll(true),
    activeCandidate: candidates.activeCandidate,
    pickCandidate: selection.pickCandidate,
    choice: candidates.choice,
    canSkip: canSkipBill(candidates.activeItem),
    skipPending: skip.skipPending,
    marking: mark.marking,
    submitMark: mark.submitMark,
    skipMonth: skip.skipMonth,
  };
}
