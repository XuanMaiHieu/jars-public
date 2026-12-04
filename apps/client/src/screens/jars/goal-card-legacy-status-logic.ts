import { monthsUntilDeadline } from "@jars/core";
import { bpsToPercentText, shortVnd } from "./jar-shared";

type LegacyGoalStatusInput = {
  deadline: string | null;
  feedMonthly: number | null;
  feedBps: number | null;
  status: string;
  balance: number;
  daysToDeadline: number;
  target: number;
  today: string;
};

/** Dòng trạng thái cho mục tiêu chưa có dữ liệu kỳ. */
export function legacyGoalStatus(p: LegacyGoalStatusInput) {
  const months =
    p.deadline === null ? null : monthsUntilDeadline(p.today, p.deadline);
  const overdue = p.deadline !== null && months === null;
  const feedText =
    p.feedMonthly != null
      ? `Tách ${shortVnd(p.feedMonthly)}/tháng từ hũ mẹ`
      : p.feedBps !== null
        ? bpsToPercentText(p.feedBps)
        : "0%";
  const reached =
    p.status === "reached" || (p.target > 0 && p.balance >= p.target);
  const late = !reached && overdue;
  let statusLine: string;
  if (reached) statusLine = "Đã đạt mục tiêu · tự dừng nhận";
  else if (overdue) statusLine = "Quá hạn";
  else {
    const timeText =
      p.deadline === null
        ? `còn ${p.daysToDeadline} ngày`
        : `còn ${months} tháng`;
    statusLine =
      p.feedMonthly != null
        ? `${timeText} · ${feedText}`
        : `${timeText} · nhận ${feedText} mỗi lần nạp · đúng nhịp`;
  }
  return { statusLine, late, reached };
}
