import type { JarDetail, TransactionListItem } from "@jars/core";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useDataService } from "../../data/data-provider";
import { missingIncomeSourceMonths } from "./jar-detail-income-logic";

/** Truy vấn các giao dịch thu nhập gốc để hiển thị chi tiết phân bổ trong sổ hũ. */
export function useJarDetailIncomeTxs(
  jar: JarDetail | undefined,
  month: string,
) {
  const service = useDataService();
  const hasAllocate = Boolean(
    jar?.entries.some((e) => e.kind === "allocate" && e.sourceTxId !== null),
  );
  const monthTxQuery = useQuery({
    queryKey: ["jar-detail-income-txs", month],
    queryFn: () => service.listTransactions({ month }),
    enabled: hasAllocate,
  });
  const sourceMonths = useMemo(
    () =>
      missingIncomeSourceMonths(
        jar?.entries ?? [],
        month,
        monthTxQuery.data ?? [],
      ),
    [jar?.entries, month, monthTxQuery.data],
  );
  const sourceMonthQueries = useQueries({
    queries: sourceMonths.map((sourceMonth) => ({
      queryKey: ["jar-detail-income-txs", sourceMonth],
      queryFn: () => service.listTransactions({ month: sourceMonth }),
      enabled: hasAllocate,
    })),
  });

  return useMemo(() => {
    const out = new Map<string, TransactionListItem>();
    const transactions = [
      ...(monthTxQuery.data ?? []),
      ...sourceMonthQueries.flatMap((query) => query.data ?? []),
    ];
    for (const tx of transactions) {
      if (tx.category.type === "income") out.set(tx.id, tx);
    }
    return out;
  }, [monthTxQuery.data, sourceMonthQueries]);
}
