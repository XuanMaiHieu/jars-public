import { formatVnDate } from "@jars/core";
import {
  applyCalcKey,
  type CalcKey,
  evaluateExpression,
  hasOperator,
  useToast,
} from "@jars/ui/components";
import { useMemo, useState } from "react";
import { userMessage } from "../../data/errors";
import {
  useAllocationPreview,
  useApplyAllocation,
  useIncomeRules,
  useJars,
  useUnallocatedIncome,
} from "../../data/queries";
import { recomputeInteractiveSplit } from "./income-split-logic";
import { vnd } from "./jar-shared";
import type { PendingIncomeSplitRequest } from "./pending-split-store";

/** State và thao tác áp dụng cho một lần chia khoản thu. */
export function useIncomeSplit({
  request,
  onClose,
}: {
  request: PendingIncomeSplitRequest;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const previewQuery = useAllocationPreview({ txId: request.txId });
  const jarsQuery = useJars();
  const rulesQuery = useIncomeRules();
  const unallocQuery = useUnallocatedIncome();
  const applyMutation = useApplyAllocation();
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [editingJarId, setEditingJarId] = useState<string | null>(null);
  const [expr, setExpr] = useState("0");

  const openJars = jarsQuery.data?.jars ?? [];
  const preview = previewQuery.data;
  const matchedRule = useMemo(
    () =>
      preview?.ruleId
        ? (rulesQuery.data?.find((rule) => rule.id === preview.ruleId) ?? null)
        : null,
    [preview?.ruleId, rulesQuery.data],
  );
  const pendingMeta = useMemo(
    () =>
      unallocQuery.data?.find((item) => item.transaction.id === request.txId)
        ?.transaction ?? null,
    [unallocQuery.data, request.txId],
  );
  const incomeAmount =
    preview?.amount ?? request.amount ?? pendingMeta?.amount ?? 0;
  const incomeTitle =
    request.categoryName ?? pendingMeta?.category.name ?? "Khoản thu";
  const datePart = pendingMeta
    ? `${formatVnDate(pendingMeta.occurredAt, "short").slice(0, 5)} · `
    : "";
  const subTitle = `${datePart}${matchedRule ? `theo công thức ${matchedRule.name}` : "chia theo gợi ý"}`;

  // Giá trị biểu thức đang gõ chỉ là override tạm thời đến khi đổi dòng/lưu.
  const effectiveOverrides = useMemo(() => {
    if (!editingJarId) return overrides;
    const calc = evaluateExpression(expr);
    if (!calc.ok) return overrides;
    return { ...overrides, [editingJarId]: Math.max(0, calc.value) };
  }, [editingJarId, expr, overrides]);
  const split = useMemo(() => {
    if (!preview) return null;
    return recomputeInteractiveSplit({
      amount: incomeAmount,
      rule: matchedRule,
      preview,
      openJars,
      overridesByJarId: effectiveOverrides,
    });
  }, [preview, incomeAmount, matchedRule, openJars, effectiveOverrides]);
  const editingRow =
    split?.displayRows.find((row) => row.jarId === editingJarId) ?? null;
  const hasEdits = Object.keys(effectiveOverrides).length > 0;

  const startEditRow = (jarId: string, curAmount: number) => {
    if (editingJarId && editingJarId !== jarId) {
      const previous = evaluateExpression(expr);
      if (previous.ok) {
        setOverrides((current) => ({
          ...current,
          [editingJarId]: Math.max(0, previous.value),
        }));
      }
    }
    setEditingJarId(jarId);
    setExpr(String(curAmount));
  };
  const pressKey = (key: CalcKey) =>
    setExpr((current) => applyCalcKey(current, key));
  const equals = () => {
    const calc = evaluateExpression(expr);
    if (hasOperator(expr) && calc.ok) setExpr(String(calc.value));
  };
  const resetOne = () => {
    if (!editingJarId) return;
    setOverrides((current) => {
      const next = { ...current };
      delete next[editingJarId];
      return next;
    });
    setEditingJarId(null);
    setExpr("0");
  };
  const resetAll = () => {
    setOverrides({});
    setEditingJarId(null);
    setExpr("0");
  };
  const submit = () => {
    if (!split?.canApply) return;
    applyMutation.mutate(
      { txId: request.txId, lines: split.applyLines },
      {
        onSuccess: () => {
          showToast({
            message: `Đã chia ${vnd(incomeAmount)} vào các hũ`,
            tone: "success",
          });
          onClose();
        },
        onError: (cause) =>
          showToast({ message: userMessage(cause), tone: "error" }),
      },
    );
  };

  return {
    applyMutation,
    editingJarId,
    editingRow,
    equals,
    expr,
    hasEdits,
    incomeAmount,
    incomeTitle,
    openJars,
    preview,
    previewQuery,
    pressKey,
    resetAll,
    resetOne,
    setEditingJarId,
    split,
    startEditRow,
    subTitle,
    submit,
  };
}
