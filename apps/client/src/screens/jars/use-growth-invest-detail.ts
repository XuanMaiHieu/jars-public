import type { JarDetail, JarView } from "@jars/core";
import {
  useInvestmentEntries,
  useInvestmentOverview,
} from "../../data/investment-queries";
import {
  buildGrowthInvestSummary,
  isPrimarySavingJar,
} from "./growth-invest-logic";

/** Lấy dữ liệu Đầu tư và giao dịch đổi tài sản cho hũ Tăng trưởng đầu tiên. */
export function useGrowthInvestDetail(
  d: JarDetail,
  jarsMap: ReadonlyMap<string, JarView>,
  month: string,
) {
  const isPrimary = isPrimarySavingJar(d, jarsMap.values());
  const overviewQuery = useInvestmentOverview({ enabled: isPrimary });
  const entriesQuery = useInvestmentEntries(month, { enabled: isPrimary });

  return {
    investSummary: isPrimary
      ? buildGrowthInvestSummary(d.balance, overviewQuery.data)
      : null,
    investEntries: isPrimary ? (entriesQuery.data ?? []) : [],
  };
}
