import type { JarDetail } from "@jars/core";
import { monthOf, type TransactionListItem } from "@jars/core";

type IncomeEntryRef = Pick<
  JarDetail["entries"][number],
  "kind" | "sourceTxId" | "occurredAt"
>;

/** Tháng cần tải thêm để tìm khoản Thu nguồn của các dòng chia trong sổ hũ. */
export function missingIncomeSourceMonths(
  entries: IncomeEntryRef[],
  currentMonth: string,
  currentMonthTransactions: Pick<TransactionListItem, "id">[],
): string[] {
  const loadedIds = new Set(currentMonthTransactions.map((tx) => tx.id));
  const months = new Set<string>();
  for (const entry of entries) {
    if (
      entry.kind !== "allocate" ||
      entry.sourceTxId === null ||
      loadedIds.has(entry.sourceTxId)
    ) {
      continue;
    }
    const sourceMonth = monthOf(entry.occurredAt);
    if (sourceMonth !== currentMonth) months.add(sourceMonth);
  }
  return [...months].sort();
}
