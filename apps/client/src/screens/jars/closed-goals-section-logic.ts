import type { JarDetail, JarView } from "@jars/core";
import { toDmy, vnd } from "./jar-shared";

export interface ClosedGoalDetailModel {
  spent: number;
  target: number;
  pct: number;
  deposited: number;
  refunded: number;
  balance: number;
  parentLabel: string;
  summaryLine: string;
}

/** Lọc các mục tiêu đã đóng thuộc một hũ mẹ. */
export function closedGoalsForParent(
  closedGoals: readonly JarView[],
  parentId: string,
): JarView[] {
  return closedGoals.filter((g) => g.parentId === parentId);
}

/** Dòng phụ cho một hàng mục tiêu đã đóng (hũ cha hoặc tab Hũ). */
export function formatClosedGoalRowMeta(
  goal: JarView,
  parentName?: string,
): string {
  const spent = goal.totalSpent ?? goal.monthSpent;
  const spendPart =
    goal.target !== null && goal.target > 0
      ? `Đã chi ${vnd(spent)} / ${vnd(goal.target)} ₫`
      : `Đã chi ${vnd(spent)} ₫`;
  return parentName ? `${parentName} · ${spendPart}` : spendPart;
}

/** Dòng mô tả dưới tiêu đề trong màn chi tiết hũ. */
export function jarDetailSubtitle(d: JarDetail): string {
  if (d.kind === "saving") return `Tích luỹ · bắt đầu ${toDmy(d.startDate)}`;
  if (d.kind === "goal") {
    return d.status === "closed"
      ? `Mục tiêu đã đóng · bắt đầu ${toDmy(d.startDate)}`
      : `Mục tiêu · bắt đầu ${toDmy(d.startDate)}`;
  }
  return `${d.categoryIds.length} danh mục · bắt đầu ${toDmy(d.startDate)}`;
}

/** Dữ liệu tóm tắt cho thẻ chi tiết mục tiêu đã đóng (`V2MucTieuDaDong.dc.html`). */
export function buildClosedGoalDetailModel(
  d: JarDetail,
  parentName: string | null,
): ClosedGoalDetailModel {
  const spent = d.totalSpent ?? d.monthSpent;
  const target = d.target ?? 0;
  const pct =
    target > 0 ? Math.min(100, Math.round((spent / target) * 100)) : 0;
  const deposited = d.totalIn ?? Math.max(0, spent + d.balance);
  const refunded = Math.max(0, deposited - spent - d.balance);
  const parentLabel = parentName ?? "Chưa chia";
  const parts = [
    `Đã nạp ${vnd(deposited)}`,
    refunded > 0 ? `Hoàn về ${parentLabel} ${vnd(refunded)}` : null,
    `Còn lại ${vnd(d.balance)} ₫`,
  ].filter((p): p is string => p !== null);

  return {
    spent,
    target,
    pct,
    deposited,
    refunded,
    balance: d.balance,
    parentLabel,
    summaryLine: parts.join(" · "),
  };
}
