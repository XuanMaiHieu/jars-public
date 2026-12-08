import { foldVn, type JarView } from "@jars/core";
import { buildGoalCardModel, type GoalCardModel } from "./goal-card-logic";
import { billsSummaryDisplay } from "./jar-bills-summary-logic";
import { shortVnd, vnd } from "./jar-shared";

export { buildGoalCardModel, type GoalCardModel } from "./goal-card-logic";
export {
  buildJarLedgerDays,
  type JarLedgerDay,
  type JarLedgerRow,
  type JarLedgerSummary,
} from "./jar-ledger-logic";

export interface PartitionedJars {
  savingJar: JarView | null;
  extraSavingJars: JarView[];
  spendJars: JarView[];
  standaloneGoals: JarView[];
}

export function hasMonthlyJarIn(monthIn: number): boolean {
  return monthIn !== 0;
}

/** Tách danh sách hũ cấp trên: Tăng trưởng (saving đầu), hũ chi tiêu, mục tiêu độc lập. */
export function partitionOverviewJars(
  jars: readonly JarView[],
): PartitionedJars {
  const ordered = [...jars].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
  );
  let savingJar: JarView | null = null;
  const extraSavingJars: JarView[] = [];
  const spendJars: JarView[] = [];
  const standaloneGoals: JarView[] = [];
  for (const jar of ordered) {
    if (jar.kind === "saving") {
      if (savingJar === null) savingJar = jar;
      else extraSavingJars.push(jar);
    } else if (jar.kind === "spend") {
      spendJars.push(jar);
    } else {
      standaloneGoals.push(jar);
    }
  }
  return { savingJar, extraSavingJars, spendJars, standaloneGoals };
}

/** Gợi ý hũ bù khi một hũ bị âm: ưu tiên Dự phòng > Tăng trưởng > hũ dương lớn nhất. */
export function pickDonorJar(
  negJarId: string,
  jars: readonly JarView[],
): JarView | null {
  const candidates = jars.filter(
    (jar) => jar.id !== negJarId && jar.kind !== "goal" && jar.balance > 0,
  );
  if (candidates.length === 0) return null;
  const emergency = candidates.find(
    (jar) =>
      jar.kind === "spend" &&
      foldVn(jar.name).toLowerCase().includes("du phong"),
  );
  if (emergency) return emergency;
  const saving = candidates.find((jar) => jar.kind === "saving");
  if (saving) return saving;
  return [...candidates].sort((a, b) => b.balance - a.balance)[0] ?? null;
}

export interface SpendJarCardModel {
  jar: JarView;
  balanceText: string;
  monthSubline: string;
  billsCardLine: string | null;
  barPct: number;
  isNegative: boolean;
  isHighRatio: boolean;
  donor: JarView | null;
  children: GoalCardModel[];
  ariaLabel: string;
}

export function buildSpendJarCardModel(
  jar: JarView,
  allTopJars: readonly JarView[],
): SpendJarCardModel {
  const isNegative = jar.balance < 0;
  const limit = jar.monthlyLimitStatus ?? null;
  const ratio = limit
    ? limit.pct / 100
    : jar.monthIn > 0
      ? jar.monthSpent / jar.monthIn
      : jar.monthSpent > 0
        ? 1
        : 0;
  const barPct = Math.min(100, Math.max(0, ratio * 100));
  const donor = isNegative ? pickDonorJar(jar.id, allTopJars) : null;
  const spentText = jar.monthSpent > 0 ? shortVnd(jar.monthSpent) : "0";
  const monthSubline = limit
    ? limit.remaining >= 0
      ? `Tháng này còn ${shortVnd(limit.remaining)} / ${shortVnd(limit.limit)}`
      : `Vượt giới hạn +${shortVnd(Math.abs(limit.remaining))}`
    : `Tháng này: nạp ${shortVnd(jar.monthIn)} · chi ${spentText}`;
  const billsCardLine = jar.bills
    ? billsSummaryDisplay(jar.bills, limit !== null).cardLine
    : null;
  return {
    jar,
    balanceText: vnd(jar.balance),
    monthSubline,
    billsCardLine,
    barPct,
    isNegative,
    isHighRatio: !isNegative && (limit ? limit.status !== "ok" : ratio > 0.85),
    donor,
    children: jar.children.map((goal) =>
      buildGoalCardModel(goal, undefined, jar.name, {
        icon: jar.icon,
        color: jar.color,
      }),
    ),
    ariaLabel: `${jar.name}${isNegative ? `: âm ${vnd(Math.abs(jar.balance))}` : `: còn ${vnd(jar.balance)}`} đồng. ${monthSubline}`,
  };
}

export interface SparklinePaths {
  lineD: string;
  areaD: string;
  endX: number;
  endY: number;
}

/** Sinh path SVG cho sparkline nhỏ trên thẻ Tăng trưởng. */
export function buildSparklinePaths(
  values: readonly number[],
  width = 112,
  height = 34,
): SparklinePaths {
  const points =
    values.length === 0
      ? [0, 0]
      : values.length === 1
        ? [values[0] ?? 0, values[0] ?? 0]
        : values;
  const padX = 4;
  const padTop = 3;
  const padBottom = 4;
  const minVal = Math.min(...points);
  const maxVal = Math.max(...points);
  const span = Math.max(1, maxVal - minVal);
  const lo = minVal - span * 0.1;
  const hi = maxVal + span * 0.1;
  const xAt = (index: number) =>
    padX + ((width - padX * 2) * index) / Math.max(1, points.length - 1);
  const yAt = (value: number) =>
    height -
    padBottom -
    ((value - lo) / (hi - lo)) * (height - padTop - padBottom);
  const lineD = points
    .map(
      (value, index) =>
        `${index === 0 ? "M" : "L"}${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)}`,
    )
    .join(" ");
  const lastX = xAt(points.length - 1);
  const lastY = yAt(points[points.length - 1] ?? 0);
  return {
    lineD,
    areaD: `${lineD} L${lastX.toFixed(1)} ${height} L${xAt(0).toFixed(1)} ${height} Z`,
    endX: lastX,
    endY: lastY,
  };
}

/** Dòng phụ trong chi tiết hũ Tăng trưởng (`saving`): nạp tháng này + mượn·nợ + đầu tư. */
export function formatSavingJarSubline(
  jar: Pick<JarView, "monthIn" | "loanNet" | "investNet">,
): string {
  const parts = [`Tháng này: nạp ${vnd(jar.monthIn)}`];
  if (jar.loanNet !== 0) parts.push(`mượn·nợ ${vnd(jar.loanNet)}`);
  if (jar.investNet !== 0) parts.push(`đầu tư ${vnd(jar.investNet)}`);
  return parts.join(" · ");
}
