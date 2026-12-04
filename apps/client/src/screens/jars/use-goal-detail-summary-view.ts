import type { JarDetail } from "@jars/core";
import { useJarsUi } from "@jars/ui/components";
import {
  goalCycleDetailDisplay,
  goalDetailFeedDisplay,
} from "./jar-goal-cycle-logic";
import { resolveJarVisual } from "./jar-shared";

export function useGoalDetailSummaryView(d: JarDetail) {
  const { palette } = useJarsUi();
  const cycles = d.progress?.cycles;
  if (!d.progress || !cycles) return null;
  const visual = resolveJarVisual(d, palette.acc);
  const detail = goalCycleDetailDisplay({
    cycles,
    target: d.progress.target,
    balance: d.balance,
    feedMonthly: d.feedMonthly ?? null,
    today: cycles.cycleStart,
  });
  const feedInfo = goalDetailFeedDisplay({
    feedMonthly: d.feedMonthly ?? null,
    feedBps: d.feedBps,
    monthReceived: d.progress.monthReceived,
  });
  const pct = Math.min(100, Math.max(0, d.progress.pct));
  const doneBar =
    cycles.effectiveStatus === "spent-done" ||
    cycles.effectiveStatus === "enough-for-cycle";
  return { palette, visual, detail, feedInfo, pct, doneBar };
}
