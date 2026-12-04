import {
  type JarBillItemView,
  type JarDetail,
  monthOf,
  nowIso,
} from "@jars/core";
import { breakpoints } from "@jars/ui";
import { useState } from "react";
import { Platform, useWindowDimensions } from "react-native";
import type { BillFormTarget, BillMarkTarget } from "./jar-bills-overlays";
import { billsSummaryDisplay } from "./jar-bills-summary-logic";
import { useBillActions } from "./use-bill-actions";

export function useJarBillsSection(d: JarDetail) {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === "web" && width >= breakpoints.desktop;
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [formTarget, setFormTarget] = useState<BillFormTarget>(null);
  const [markTarget, setMarkTarget] = useState<BillMarkTarget>(null);
  const handleAction = useBillActions({
    onOpenMark: (item) => setMarkTarget({ item, initialMonth: item.month }),
    onOpenEdit: (bill, paidAmount) =>
      setFormTarget({ mode: "edit", bill, paidAmount }),
  });
  const currentMonth = d.bills?.month ?? monthOf(nowIso());
  const summary = d.bills ? billsSummaryDisplay(d.bills) : null;
  const toggleExpand = (id: string) =>
    setExpandedId((cur) => (cur === id ? null : id));
  const markPrevious = (item: JarBillItemView) =>
    setMarkTarget({ item, initialMonth: item.month });
  return {
    desktop,
    expandedId,
    formTarget,
    markTarget,
    handleAction,
    currentMonth,
    summary,
    toggleExpand,
    markPrevious,
    add: () => setFormTarget({ mode: "create" }),
    closeForm: () => setFormTarget(null),
    closeMark: () => setMarkTarget(null),
  };
}
