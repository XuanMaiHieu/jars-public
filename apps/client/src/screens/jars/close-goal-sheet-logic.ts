import { formatVnd } from "@jars/core";

export type CloseGoalKind = "refund" | "zero" | "shortfall";

export type CloseGoalDest =
  | {
      kind: "parent";
      name: string;
      icon: string | null;
      color: string | null;
    }
  | {
      kind: "unallocated";
      name: "Chưa chia";
      icon: null;
      color: null;
    };

export interface CloseGoalSummaryInput {
  name: string;
  balance: number;
  totalSpent: number;
  dest: CloseGoalDest;
}

export interface CloseGoalSummary {
  kind: CloseGoalKind;
  title: string;
  dest: CloseGoalDest;
  heroLabel: string;
  heroAmountText: string;
  depositedText: string;
  spentText: string;
  summaryRowLabel: string;
  summaryRowAmountText: string;
  confirmLabel: string;
}

/** Tính toàn bộ nhãn & số tiền đối chiếu cho sheet đóng mục tiêu (ADR 26). */
export function buildCloseGoalSummary(
  input: CloseGoalSummaryInput,
): CloseGoalSummary {
  const { name, balance, totalSpent, dest } = input;
  const deposited = balance + totalSpent;
  const title = `Đóng mục tiêu “${name}”`;
  const depositedText = formatVnd(deposited);
  const spentText = totalSpent > 0 ? `−${formatVnd(totalSpent)}` : formatVnd(0);

  if (balance > 0) {
    const amountText = `+${formatVnd(balance)}`;
    return {
      kind: "refund",
      title,
      dest,
      heroLabel:
        dest.kind === "parent"
          ? "Sẽ hoàn về hũ mẹ"
          : "Sẽ hoàn về Tiền chưa chia",
      heroAmountText: amountText,
      depositedText,
      spentText,
      summaryRowLabel: `Hoàn về ${dest.name}`,
      summaryRowAmountText: amountText,
      confirmLabel: `Đóng & hoàn ${formatVnd(balance)}`,
    };
  }

  if (balance < 0) {
    const absText = formatVnd(Math.abs(balance));
    const negText = `−${absText}`;
    return {
      kind: "shortfall",
      title,
      dest,
      heroLabel:
        dest.kind === "parent"
          ? `Bù phần chi vượt từ ${dest.name}`
          : "Bù phần chi vượt từ Chưa chia",
      heroAmountText: negText,
      depositedText,
      spentText,
      summaryRowLabel: `Bù từ ${dest.name}`,
      summaryRowAmountText: negText,
      confirmLabel: `Đóng & bù ${absText}`,
    };
  }

  return {
    kind: "zero",
    title,
    dest,
    heroLabel: "Không còn tiền dư để hoàn",
    heroAmountText: formatVnd(0),
    depositedText,
    spentText,
    summaryRowLabel: `Hoàn về ${dest.name}`,
    summaryRowAmountText: formatVnd(0),
    confirmLabel: "Đóng mục tiêu",
  };
}
