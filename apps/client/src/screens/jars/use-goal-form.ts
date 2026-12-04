import {
  isGoalParentEligible,
  type JarView,
  monthsUntilDeadline,
  nowIso,
  parseVndInput,
  toVnIso,
} from "@jars/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { useIncomeRules, useJar, useJars } from "../../data/queries";
import {
  estimateParentMonthlyFeed,
  evaluateFixedGoalPlan,
  evaluateGoalPlan,
  resolveGoalFeedBps,
  resolveGoalFixedMonthlyFeed,
} from "./jar-goal-logic";
import { resolveInitialGoalDeadline } from "./jar-goal-submit-logic";
import {
  addMonthsToDate,
  parseDmy,
  percentInputToBps,
  toDmy,
} from "./jar-shared";
import { useGoalRepeatState } from "./use-goal-repeat-state";
import { useGoalSubmit } from "./use-goal-submit";

export type GoalFeedMode = "fixed" | "percent";

interface UseGoalFormParams {
  editId?: string | undefined;
  initialParentId?: string | undefined;
  onClose: () => void;
}

/** Giữ toàn bộ state, tính toán và ghi dữ liệu cho form mục tiêu. */
export function useGoalForm({
  editId,
  initialParentId,
  onClose,
}: UseGoalFormParams) {
  const [today] = useState(() => toVnIso(nowIso()).slice(0, 10));
  const jarsQuery = useJars();
  const rulesQuery = useIncomeRules();
  const editQuery = useJar(editId ?? "", undefined, {
    enabled: Boolean(editId),
  });
  const isEdit = Boolean(editId);
  const existing = editQuery.data;
  const topJars = jarsQuery.data?.jars ?? [];
  const eligibleParents = useMemo(
    () => topJars.filter((jar) => isGoalParentEligible(jar)),
    [topJars],
  );
  const [parentId, setParentId] = useState(
    () => existing?.parentId ?? initialParentId ?? eligibleParents[0]?.id ?? "",
  );
  const [name, setName] = useState(() => existing?.name ?? "");
  const [targetDigits, setTargetDigits] = useState(() =>
    existing?.target ? String(existing.target) : "8000000",
  );
  const [initDigits, setInitDigits] = useState("0");
  const [deadlineDmy, setDeadlineDmy] = useState(() =>
    existing?.deadline
      ? toDmy(existing.deadline)
      : toDmy(addMonthsToDate(today, 6)),
  );
  const [customPctText, setCustomPctText] = useState(() =>
    existing?.feedBps !== null && existing?.feedBps !== undefined
      ? String(existing.feedBps / 100).replace(".", ",")
      : "",
  );
  const [feedMode, setFeedMode] = useState<GoalFeedMode>(() =>
    existing?.feedBps !== null && existing?.feedBps !== undefined
      ? "percent"
      : "fixed",
  );
  const [monthlyDigits, setMonthlyDigits] = useState(() =>
    existing?.feedMonthly ? String(existing.feedMonthly) : "1000000",
  );
  const hydratedId = useRef<string | null>(existing?.id ?? null);
  useEffect(() => {
    if (!existing || hydratedId.current === existing.id) return;
    hydratedId.current = existing.id;
    setParentId(existing.parentId ?? "");
    setName(existing.name);
    setTargetDigits(existing.target ? String(existing.target) : "8000000");
    setDeadlineDmy(toDmy(resolveInitialGoalDeadline(existing, today)));
    setFeedMode(existing.feedBps != null ? "percent" : "fixed");
    setCustomPctText(
      existing.feedBps != null
        ? String(existing.feedBps / 100).replace(".", ",")
        : "",
    );
    setMonthlyDigits(
      existing.feedMonthly ? String(existing.feedMonthly) : "1000000",
    );
  }, [existing, today]);
  const [error, setError] = useState<string | null>(null);
  const selectedParent: JarView | null =
    eligibleParents.find((parent) => parent.id === parentId) ??
    eligibleParents[0] ??
    null;
  const siblingBps = useMemo(() => {
    if (!selectedParent) return 0;
    return selectedParent.children
      .filter((child) => child.status !== "closed" && child.id !== editId)
      .reduce((sum, child) => sum + (child.feedBps ?? 0), 0);
  }, [selectedParent, editId]);
  const parentDetailQuery = useJar(selectedParent?.id ?? "", undefined, {
    enabled: Boolean(selectedParent?.id),
  });
  const avgParentFeed = selectedParent
    ? estimateParentMonthlyFeed(selectedParent, rulesQuery.data ?? [])
    : 1_400_000;
  const avgParentSpend =
    selectedParent?.kind === "saving"
      ? 0
      : (parentDetailQuery.data?.monthSpent ?? selectedParent?.monthSpent ?? 0);
  const targetVal = parseVndInput(targetDigits) ?? 0;
  const initVal = isEdit ? 0 : (parseVndInput(initDigits) ?? 0);
  const deadline = parseDmy(deadlineDmy);
  const parsedDeadline = deadline ?? addMonthsToDate(today, 6);
  const initialDeadlineIso = resolveInitialGoalDeadline(existing, today);
  const months = monthsUntilDeadline(today, parsedDeadline);
  const repeat = useGoalRepeatState({
    isEdit,
    existing,
    initialDeadlineIso,
    deadlineIso: parsedDeadline,
    targetVal,
  });
  const {
    repeatChoiceState,
    setRepeatChoiceState,
    customRepeatMonths,
    setCustomRepeatMonths,
    repeatState,
  } = repeat;
  const effectiveGoalBalance =
    isEdit && existing?.progress?.cycles && targetVal === (existing.target ?? 0)
      ? Math.max(0, targetVal - existing.progress.cycles.missing)
      : (existing?.balance ?? 0);
  const customBps =
    customPctText.trim() === "" ? null : percentInputToBps(customPctText);
  const monthlyFeed = parseVndInput(monthlyDigits) ?? 0;
  const evaluation = evaluateGoalPlan({
    parentName: selectedParent?.name ?? "Hũ mẹ",
    parentBalance: selectedParent?.balance ?? 0,
    avgParentFeed,
    avgParentSpend,
    siblingBps,
    target: Math.max(1, targetVal),
    currentGoalBalance: effectiveGoalBalance,
    initTransfer: initVal,
    months,
    today,
    deadline: parsedDeadline,
    customFeedBps: customBps,
  });
  const fixedEvaluation = evaluateFixedGoalPlan({
    target: Math.max(1, targetVal),
    currentGoalBalance: effectiveGoalBalance,
    initTransfer: initVal,
    monthlyFeed,
    averageParentFeed: avgParentFeed,
    today,
    deadline: parsedDeadline,
  });
  const effectiveFeedBps = resolveGoalFeedBps({
    evaluation,
    customFeedBps: customBps,
    previousFeedBps: existing?.feedBps,
  });
  const effectiveMonthlyFeed = resolveGoalFixedMonthlyFeed(monthlyFeed);
  const { busy, submit } = useGoalSubmit({
    isEdit,
    editId,
    existing,
    selectedParent,
    name,
    targetVal,
    initVal,
    deadlineDmy,
    initialDeadlineIso,
    today,
    feedMode,
    effectiveFeedBps,
    effectiveMonthlyFeed,
    monthlyFeed,
    siblingBps,
    repeatError: repeatState.repeatError,
    renewMonths: repeatState.renewMonths,
    setError,
    onClose,
  });

  const pickTerm = (nextMonths: number) => {
    setDeadlineDmy(toDmy(addMonthsToDate(today, nextMonths)));
  };
  const selectParent = (nextParentId: string) => {
    setParentId(nextParentId);
    setInitDigits("0");
  };

  return {
    avgParentFeed,
    busy,
    customPctText,
    customRepeatMonths,
    deadline,
    deadlineDmy,
    error,
    evaluation,
    feedMode,
    fixedEvaluation,
    initDigits,
    isEdit,
    monthlyDigits,
    monthlyFeed,
    months,
    name,
    eligibleParents,
    repeatChoiceState,
    repeatState,
    selectParent,
    selectedParent,
    setCustomPctText,
    setCustomRepeatMonths,
    setDeadlineDmy,
    setFeedMode,
    setInitDigits,
    setMonthlyDigits,
    setName,
    setRepeatChoiceState,
    setTargetDigits,
    targetDigits,
    today,
    pickTerm,
    submit,
  };
}
