import {
  type CheckpointListItem,
  formatVnDate,
  formatVnd,
  type LoanEntryListItem,
} from "@jars/core";
import type { MonthRow } from "../../data/queries";
import { checkpointSubline } from "../balance/balance-logic";
import { type LoanDayRow, loanDayRow } from "../loans/loans-logic";

/** Giao dịch trong nhóm ngày, kèm số tiền có dấu đã định dạng. */
export interface DayItem {
  row: MonthRow;
  time: string;
  /** Có dấu, không ký hiệu ₫: "−28.000" / "+1.000.000". */
  amountText: string;
}

/** Lần chốt số dư nằm xen trong danh sách ngày (không cộng vào tổng ngày). */
export interface DayCheckpoint {
  checkpoint: CheckpointListItem;
  time: string;
  /** "Điều chỉnh +X · 22:41" / "Bắt đầu tính số dư · 00:00". */
  sub: string;
  /** Số tiền đã chốt, không dấu ₫: "100.000.000". */
  amountText: string;
}

/** Lần ghi mượn/nợ xen trong danh sách ngày (đổi Số dư, không tính Thu/Chi). */
export interface DayLoan {
  entry: LoanEntryListItem;
  time: string;
  row: LoanDayRow;
}

/** Một dòng trong ngày: giao dịch, lần chốt hoặc lần ghi mượn/nợ, đã xếp theo thời gian. */
export type DayEntry =
  | { kind: "tx"; key: string; item: DayItem }
  | { kind: "checkpoint"; key: string; item: DayCheckpoint }
  | { kind: "loan"; key: string; item: DayLoan };

export interface DayGroup {
  /** Khoá ngày VN dạng dd/mm/yyyy (ổn định, dùng làm key list). */
  key: string;
  /** "Thứ Bảy, 14/11". */
  label: string;
  /** Tổng ngày = thu − chi (số nguyên có dấu). */
  net: number;
  /** "−28.000". */
  totalText: string;
  /** Chỉ giao dịch (không gồm lần chốt). */
  items: DayItem[];
  /** Giao dịch + lần chốt, mới nhất trước. */
  entries: DayEntry[];
}

/** Số tiền có dấu của một giao dịch: thu dương, chi âm. */
export function signedAmount(row: MonthRow): number {
  return row.category.type === "income" ? row.amount : -row.amount;
}

export function signedText(value: number): string {
  return formatVnd(value, { sign: "always", symbol: false });
}

/**
 * Nhóm giao dịch (và lần chốt số dư, lần ghi mượn/nợ, nếu có) theo ngày giờ VN, ngày mới
 * nhất trước; trong ngày cũng mới nhất trước. Lần chốt và lần ghi mượn/nợ không cộng vào
 * tổng ngày (`net`, `totalText`).
 * Không đổi mảng đầu vào.
 */
export function groupByDay(
  rows: readonly MonthRow[],
  checkpoints: readonly CheckpointListItem[] = [],
  loanEntries: readonly LoanEntryListItem[] = [],
): DayGroup[] {
  type Raw =
    | { at: string; kind: "tx"; row: MonthRow }
    | { at: string; kind: "checkpoint"; cp: CheckpointListItem }
    | { at: string; kind: "loan"; entry: LoanEntryListItem };
  const raws: Raw[] = [
    ...rows.map((row): Raw => ({ at: row.occurredAt, kind: "tx", row })),
    ...checkpoints.map((cp): Raw => ({ at: cp.at, kind: "checkpoint", cp })),
    ...loanEntries.map(
      (entry): Raw => ({ at: entry.occurredAt, kind: "loan", entry }),
    ),
  ].sort((a, b) =>
    Date.parse(a.at) < Date.parse(b.at)
      ? 1
      : Date.parse(a.at) > Date.parse(b.at)
        ? -1
        : 0,
  );
  const groups: DayGroup[] = [];
  const byKey = new Map<string, DayGroup>();
  for (const raw of raws) {
    const key = formatVnDate(raw.at, "short");
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        label: formatVnDate(raw.at, "day-header"),
        net: 0,
        totalText: "",
        items: [],
        entries: [],
      };
      byKey.set(key, group);
      groups.push(group);
    }
    const time = formatVnDate(raw.at, "time");
    if (raw.kind === "tx") {
      const signed = signedAmount(raw.row);
      group.net += signed;
      const item: DayItem = {
        row: raw.row,
        time,
        amountText: signedText(signed),
      };
      group.items.push(item);
      group.entries.push({ kind: "tx", key: raw.row.id, item });
    } else if (raw.kind === "loan") {
      group.entries.push({
        kind: "loan",
        key: `loan-${raw.entry.id}`,
        item: { entry: raw.entry, time, row: loanDayRow(raw.entry) },
      });
    } else {
      group.entries.push({
        kind: "checkpoint",
        key: `cp-${raw.cp.id}`,
        item: {
          checkpoint: raw.cp,
          time,
          sub: checkpointSubline(raw.cp.adjustment, time),
          amountText: formatVnd(raw.cp.amount, { symbol: false }),
        },
      });
    }
  }
  for (const g of groups)
    g.totalText = g.net === 0 && g.items.length === 0 ? "" : signedText(g.net);
  return groups;
}

export interface TypeCounts {
  income: number;
  expense: number;
}

/** Số giao dịch thu / chi (thẻ tổng kết desktop: "13 giao dịch"). */
export function countByType(rows: readonly MonthRow[]): TypeCounts {
  let income = 0;
  let expense = 0;
  for (const r of rows) {
    if (r.category.type === "income") income += 1;
    else expense += 1;
  }
  return { income, expense };
}
