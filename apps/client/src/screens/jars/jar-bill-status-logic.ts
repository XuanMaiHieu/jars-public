import type { BillStatus, JarBillItemView } from "@jars/core";
import { dm, vnd } from "./jar-shared";

export type BillTone = "ok" | "warn" | "muted" | "normal";
export type BillAction =
  | "mark"
  | "skip"
  | "edit"
  | "view-transactions"
  | "unmark"
  | "mark-more"
  | "unskip";

export const BILL_ACTION_LABELS: Record<BillAction, string> = {
  mark: "Đánh dấu đã chi",
  skip: "Bỏ qua tháng này",
  edit: "Sửa",
  "view-transactions": "Xem giao dịch",
  unmark: "Bỏ đánh dấu",
  "mark-more": "Đánh dấu thêm",
  unskip: "Huỷ bỏ qua",
};

export interface BillStatusDisplay {
  label: string;
  tone: BillTone;
  icon: string;
  actions: BillAction[];
  previousMonthLine: string | null;
  previousMonthNote: string | null;
  previousMonthAction: string | null;
}

export function billStatusDisplay(item: JarBillItemView): BillStatusDisplay {
  const { label, tone, icon, actions } = billStatusContent(item.status);
  return {
    label,
    tone,
    icon,
    actions,
    previousMonthLine: item.isPreviousMonth
      ? `Tháng ${Number(item.month.slice(5))} · ${item.bill.name} chưa đánh dấu`
      : null,
    previousMonthNote: item.isPreviousMonth
      ? "Không giữ tiền — chỉ để đánh dấu muộn"
      : null,
    previousMonthAction: item.isPreviousMonth ? "Đánh dấu" : null,
  };
}

function billStatusContent(
  status: BillStatus,
): Pick<BillStatusDisplay, "label" | "tone" | "icon" | "actions"> {
  let label: string;
  let tone: BillTone;
  let icon: string;
  let actions: BillAction[];
  switch (status.kind) {
    case "skipped":
      label = "Bỏ qua tháng này";
      tone = "muted";
      icon = "do_not_disturb_on";
      actions = ["unskip", "edit"];
      break;
    case "paid":
    case "overpaid":
      label = paidLabel(status);
      if (status.kind === "overpaid")
        label += ` · dư ${vnd(status.overpaidAmount)}`;
      tone = "ok";
      icon = "check_circle";
      actions = ["view-transactions", "unmark", "edit"];
      break;
    case "underpaid":
      label = `Chi thiếu ${vnd(status.shortfall)}`;
      tone = "normal";
      icon = "pending";
      actions = ["mark-more", "view-transactions", "unmark", "edit"];
      break;
    case "upcoming":
      label = `Còn ${status.daysUntilDue} ngày (${dm(status.dueDate)})`;
      tone = "normal";
      icon = "event";
      actions = ["mark", "skip", "edit"];
      break;
    case "overdue":
      label = `Quá ${status.daysOverdue} ngày — vẫn giữ tiền`;
      tone = "warn";
      icon = "schedule";
      actions = ["mark", "skip", "edit"];
  }
  return { label, tone, icon, actions };
}

function paidLabel(
  status: Extract<BillStatus, { kind: "paid" | "overpaid" }>,
): string {
  const day = status.lastPaidDate ? dm(status.lastPaidDate) : "—";
  return status.paidCount > 1
    ? `✓ Đã chi ${status.paidCount} lần, lần cuối ${day}`
    : `✓ Đã chi ${day}`;
}
