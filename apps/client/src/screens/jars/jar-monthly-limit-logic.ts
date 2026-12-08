import type { JarMonthlyLimitView } from "@jars/core";
import { shortVnd, vnd } from "./jar-shared";

export interface MonthlyLimitDisplay {
  title: string;
  rightText: string;
  rightTone: "ok" | "warn";
  barPct: number;
  barTone: "ok" | "warn";
  metaLine: string;
  overpayNote: string | null;
  tightBalanceNote: string | null;
}

/** Dữ liệu hiển thị cho khối giới hạn chi tháng trong `JarSummaryCard`. */
export function buildMonthlyLimitDisplay(
  status: JarMonthlyLimitView,
): MonthlyLimitDisplay {
  const monthNum = Number(status.month.slice(5));
  const isOver = status.remaining < 0;
  const rightTone = status.status === "ok" ? "ok" : "warn";
  const rightText = isOver
    ? `Vượt ${vnd(Math.abs(status.remaining))} ₫`
    : `Còn ${vnd(status.remaining)} ₫`;
  const perDayText =
    status.perDay !== null && status.remaining > 0
      ? ` · ~${shortVnd(status.perDay)}/ngày`
      : "";

  return {
    title: `Giới hạn tháng ${monthNum}`,
    rightText,
    rightTone,
    barPct: Math.min(100, Math.max(0, status.pct)),
    barTone: status.status === "ok" ? "ok" : "warn",
    metaLine: `Đã chi ${shortVnd(status.spent)} / ${shortVnd(status.limit)}${perDayText}`,
    overpayNote:
      status.billOverpay > 0
        ? `Gồm ${shortVnd(status.billOverpay)} vượt khoản cố định`
        : null,
    tightBalanceNote:
      status.remaining > 0 && status.freeBalance < status.remaining
        ? `Tiền ngoài cố định chỉ còn ${shortVnd(Math.max(0, status.freeBalance))}`
        : null,
  };
}
