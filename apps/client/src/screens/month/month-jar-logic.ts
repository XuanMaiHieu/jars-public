import { foldVn, type JarsOverview, type JarView } from "@jars/core";
import { resolveJarVisual, shortVnd, vnd } from "../jars/jar-shared";
import { partitionOverviewJars } from "../jars/jars-logic";

export interface MonthJarStripRow {
  id: string;
  name: string;
  color: string;
  barColor: string;
  barPct: number;
  balanceText: string;
  isNegative: boolean;
}

export interface MonthJarStripModel {
  rows: MonthJarStripRow[];
  growth: {
    name: string;
    color: string;
    balanceShort: string;
    monthInShort: string;
    /** Ẩn chip "+0 tháng này" khi tháng này chưa nạp gì (J-56a). */
    showMonthIn: boolean;
  } | null;
  ariaLabel: string;
}

function priorityScore(j: JarView): number {
  const name = foldVn(j.name).toLowerCase();
  if (j.balance < 0) return 0;
  if (name.includes("huong thu")) return 1;
  if (name.includes("thiet yeu")) return 2;
  return 3 + j.sortOrder;
}

/** Chọn 2–3 hũ chi tiêu quan trọng nhất + dòng chân Tăng trưởng cho dải màn Tháng (`V2ThangHu.dc.html`). */
export function buildMonthJarStrip(
  overview: JarsOverview,
  fallbackColor: string,
): MonthJarStripModel | null {
  if (overview.jars.length === 0) return null;

  const { savingJar, spendJars } = partitionOverviewJars(overview.jars);
  const picked = [...spendJars]
    .sort((a, b) => priorityScore(a) - priorityScore(b))
    .slice(0, 3);

  if (picked.length === 0 && !savingJar) return null;

  const rows: MonthJarStripRow[] = picked.map((j) => {
    const visual = resolveJarVisual(j, fallbackColor);
    const isNegative = j.balance < 0;
    const ratio =
      j.monthIn > 0 ? j.monthSpent / j.monthIn : j.monthSpent > 0 ? 1 : 0;
    return {
      id: j.id,
      name: j.name,
      color: visual.color,
      barColor: isNegative ? "warn" : visual.color,
      barPct: Math.min(100, Math.max(0, ratio * 100)),
      balanceText: vnd(j.balance),
      isNegative,
    };
  });

  const growth = savingJar
    ? {
        name: savingJar.name,
        color: resolveJarVisual(savingJar, fallbackColor).color,
        balanceShort: shortVnd(savingJar.balance),
        monthInShort: shortVnd(savingJar.monthIn),
        showMonthIn: savingJar.monthIn !== 0,
      }
    : null;

  const parts = rows.map(
    (r) =>
      `${r.name} ${r.isNegative ? `âm ${vnd(Math.abs(picked.find((p) => p.id === r.id)?.balance ?? 0))}` : `còn ${r.balanceText}`}`,
  );
  if (growth) {
    parts.push(`${growth.name} ${growth.balanceShort}`);
  }

  return {
    rows,
    growth,
    ariaLabel: `Hũ: ${parts.join(", ")}. Mở tab Hũ`,
  };
}
