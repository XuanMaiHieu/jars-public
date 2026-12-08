import type { JarBillItemView, JarBillsView } from "@jars/core";
import { shortVnd, vnd } from "./jar-shared";

export interface BillsSummaryDisplay {
  cardLine: string | null;
  balanceLabel: string;
  reservedLabel: string;
  reservedValue: string;
  reservedLine: string;
  availableLabel: string;
  availableValue: string;
  availableNegative: boolean;
  availableLine: string;
  currentItems: JarBillItemView[];
  previousItems: JarBillItemView[];
}

export const BILL_SECTION_LABELS = {
  addDesktop: "Thêm khoản",
  addMobile: "Thêm",
  addAria: "Thêm khoản cố định",
  emptyMonth: "Chưa có khoản cố định nào trong tháng này.",
  closePanel: "Đóng",
  tableHeaders: {
    name: "Khoản",
    amount: "Số tiền",
    day: "Ngày",
    status: "Trạng thái",
  },
} as const;

export function formatBillsSectionTitle(month: string): string {
  return `Khoản cố định · tháng ${Number(month.slice(5))}`;
}

export function formatBillDueDayLabel(dueDay: number): string {
  return `ngày ${dueDay}`;
}

const ORDER: Record<JarBillItemView["status"]["kind"], number> = {
  overdue: 0,
  underpaid: 1,
  upcoming: 2,
  paid: 3,
  overpaid: 3,
  skipped: 4,
};

export function billsSummaryDisplay(
  view: JarBillsView,
  hasMonthlyLimit = false,
): BillsSummaryDisplay {
  const currentItems = view.items
    .filter((item) => !item.isPreviousMonth)
    .sort(compareBill);
  const previousItems = view.items
    .filter((item) => item.isPreviousMonth)
    .sort(compareBill);
  const count = currentItems.filter((item) => item.remaining > 0).length;
  const cardLine =
    currentItems.length === 0
      ? null
      : hasMonthlyLimit
        ? count > 0
          ? `Giữ ${shortVnd(view.reserved)} cho ${count} khoản cố định`
          : "Đã chi đủ khoản cố định"
        : `Ngoài cố định ${shortVnd(view.available)} · giữ ${shortVnd(view.reserved)} cho ${count} khoản`;
  return {
    cardLine,
    balanceLabel: "Tổng trong hũ",
    reservedLabel: "Giữ cố định",
    reservedValue: vnd(view.reserved),
    reservedLine: `Giữ cố định ${vnd(view.reserved)}`,
    availableLabel: "Ngoài cố định",
    availableValue: vnd(view.available),
    availableNegative: view.available < 0,
    availableLine: `Ngoài cố định ${vnd(view.available)}`,
    currentItems,
    previousItems,
  };
}

function compareBill(a: JarBillItemView, b: JarBillItemView): number {
  return (
    ORDER[a.status.kind] - ORDER[b.status.kind] ||
    a.dueDate.localeCompare(b.dueDate) ||
    a.bill.name.localeCompare(b.bill.name, "vi")
  );
}
