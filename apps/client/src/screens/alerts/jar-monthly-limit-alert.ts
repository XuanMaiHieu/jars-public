import type { JarView } from "@jars/core";
import { shortVnd, vnd } from "../jars/jar-shared";
import type { AlertItem } from "./alert-types";

/** Cảnh báo mềm khi hũ chi tiêu chạm >= 80% hoặc vượt giới hạn chi tháng (`ADR 27`). */
export function jarMonthlyLimitAlert(
  j: JarView,
  today: string,
): AlertItem | null {
  if (j.kind !== "spend" || j.status === "closed") return null;
  const lim = j.monthlyLimitStatus;
  if (!lim || lim.status === "ok") return null;

  const isOver = lim.status === "over";
  const monthNum = Number(lim.month.slice(5));
  const diff = Math.abs(lim.remaining);
  return {
    key: `jml:${j.id}:${lim.month}`,
    kind: isOver ? "over" : "warn",
    source: "jar",
    tone: "warn",
    tag: isOver ? "Vượt giới hạn tháng" : "Sắp chạm giới hạn",
    tagIcon: isOver ? "warning_amber" : "speed",
    name: j.name,
    icon: j.icon ?? "savings",
    color: j.color,
    period: `Tháng ${monthNum}`,
    bigNum: vnd(lim.spent),
    bigText: isOver ? `vượt ${shortVnd(diff)}` : `còn ${shortVnd(diff)}`,
    short: isOver
      ? `Đã vượt giới hạn tháng ${monthNum} +${shortVnd(diff)}`
      : `Sắp chạm giới hạn tháng ${monthNum} · còn ${shortVnd(diff)}`,
    sub: isOver
      ? `Đã chi ngoài cố định ${vnd(lim.spent)} / ${vnd(lim.limit)} trong tháng ${monthNum}.`
      : `Đã chi ${vnd(lim.spent)} / ${vnd(lim.limit)} giới hạn tháng ${monthNum} (${Math.round(lim.pct)}%).`,
    hint: "Các khoản cố định đã đánh dấu không tính vào giới hạn này.",
    hasBar: true,
    barPct: Math.min(100, Math.round(lim.pct)),
    spent: vnd(lim.spent),
    limit: vnd(lim.limit),
    act: "Xem hũ",
    actTarget: { pathname: "/hu/[id]", params: { id: j.id } },
    linkLabel: "Mở chi tiết hũ",
    linkTarget: { pathname: "/hu/[id]", params: { id: j.id } },
    snoozeLabel: "Ẩn hôm nay",
    snoozeUntil: today,
    sortDate: today,
  };
}
