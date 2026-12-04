/** Hàm thuần cho BudgetBar (canvas V2NganSach: thanh tiến độ + vạch "đáng lẽ đến hôm nay"). */

export interface BudgetBarGeometry {
  /** Độ dài phần đã chi, 0–100 (%). */
  fillPct: number;
  /** Vị trí vạch hôm nay, 0–100 (%); `null` = không vẽ vạch. */
  markPct: number | null;
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

/** Làm tròn 1 chữ số thập phân như canvas (`toFixed(1)`). */
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * `pct` = đã chi / hạn mức × 100 (có thể > 100 hoặc null khi chưa có hạn mức).
 * `markPct` = expected / hạn mức × 100 (null ngoài kỳ hiện tại).
 */
export function budgetBarGeometry(
  pct: number | null,
  markPct: number | null,
): BudgetBarGeometry {
  return {
    fillPct: round1(clampPct(pct ?? 0)),
    markPct: markPct === null ? null : round1(clampPct(markPct)),
  };
}
