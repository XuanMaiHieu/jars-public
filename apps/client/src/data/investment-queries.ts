// React Query hooks of the Đầu tư tab (PRD-06, ADR 21). Data layer only:
// screens (I-04) call these, never `DataService` directly.
import type {
  AssetPriceQuery,
  InvestmentEntryInput,
  InvestmentEntryPatch,
  InvestmentInput,
  InvestmentPatch,
  InvestmentSeriesRange,
} from "@jars/core";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Platform } from "react-native";
import { canRefreshPricesFor } from "./backend";
import { useDataService } from "./data-provider";
import {
  type InvestmentPricesResponse,
  investmentPricesKey,
  investmentPricesQueryOptions,
  type PriceQuote,
  type PriceResult,
  refreshInvestmentPrices,
} from "./price-api";
import {
  assetPricesKey,
  invalidateInvestmentQueries,
  investmentEntriesKey,
  investmentKey,
  investmentOverviewKey,
  investmentSeriesKey,
  investmentsKey,
} from "./query-keys";

export type { InvestmentPricesResponse, PriceQuote, PriceResult };
export { investmentPricesKey };

/** `true` trên web (HTTP); `false` trên Android/local (chỉ cập nhật qua đồng bộ). */
export const canRefreshPrices: boolean = canRefreshPricesFor(Platform.OS);

function useInvalidateInvestments() {
  const qc = useQueryClient();
  return () => invalidateInvestmentQueries(qc);
}

/** Tổng tài sản, Hôm nay, positions table (PRD-06 §6). */
export function useInvestmentOverview(opts?: { enabled?: boolean }) {
  const service = useDataService();
  return useQuery({
    queryKey: investmentOverviewKey,
    queryFn: () => service.getInvestmentOverview(),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

/** "Tổng tài sản" per day for the chart; keeps the previous range while loading. */
export function useInvestmentSeries(range: InvestmentSeriesRange) {
  const service = useDataService();
  return useQuery({
    queryKey: investmentSeriesKey(range),
    queryFn: () => service.getInvestmentSeries(range),
    placeholderData: keepPreviousData,
  });
}

/** Live positions by sort_order. */
export function useInvestments() {
  const service = useDataService();
  return useQuery({
    queryKey: investmentsKey,
    queryFn: () => service.listInvestments(),
  });
}

/** One position with its entries (newest first). */
export function useInvestment(id: string, opts?: { enabled?: boolean }) {
  const service = useDataService();
  return useQuery({
    queryKey: investmentKey(id),
    queryFn: () => service.getInvestment(id),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

/** Buy / sell entries inside `YYYY-MM`, newest first. */
export function useInvestmentEntries(
  month: string,
  opts?: { enabled?: boolean },
) {
  const service = useDataService();
  return useQuery({
    queryKey: investmentEntriesKey(month),
    queryFn: () => service.listInvestmentEntries({ month }),
    ...(opts?.enabled !== undefined ? { enabled: opts.enabled } : {}),
  });
}

/** End-of-day prices (e.g. the buy-price chart of a position). */
export function useAssetPrices(q?: AssetPriceQuery) {
  const service = useDataService();
  return useQuery({
    queryKey: assetPricesKey(q),
    queryFn: () => service.listAssetPrices(q),
  });
}

export function useCreateInvestment() {
  const service = useDataService();
  const invalidate = useInvalidateInvestments();
  return useMutation({
    mutationFn: (input: InvestmentInput) => service.createInvestment(input),
    onSuccess: invalidate,
  });
}

export function useUpdateInvestment() {
  const service = useDataService();
  const invalidate = useInvalidateInvestments();
  return useMutation({
    mutationFn: (v: { id: string; patch: InvestmentPatch }) =>
      service.updateInvestment(v.id, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteInvestment() {
  const service = useDataService();
  const invalidate = useInvalidateInvestments();
  return useMutation({
    mutationFn: (id: string) => service.deleteInvestment(id),
    onSuccess: invalidate,
  });
}

export function useRestoreInvestment() {
  const service = useDataService();
  const invalidate = useInvalidateInvestments();
  return useMutation({
    mutationFn: (id: string) => service.restoreInvestment(id),
    onSuccess: invalidate,
  });
}

export function useAddInvestmentEntry() {
  const service = useDataService();
  const invalidate = useInvalidateInvestments();
  return useMutation({
    mutationFn: (v: { investmentId: string; input: InvestmentEntryInput }) =>
      service.addInvestmentEntry(v.investmentId, v.input),
    onSuccess: invalidate,
  });
}

export function useUpdateInvestmentEntry() {
  const service = useDataService();
  const invalidate = useInvalidateInvestments();
  return useMutation({
    mutationFn: (v: { entryId: string; patch: InvestmentEntryPatch }) =>
      service.updateInvestmentEntry(v.entryId, v.patch),
    onSuccess: invalidate,
  });
}

export function useDeleteInvestmentEntry() {
  const service = useDataService();
  const invalidate = useInvalidateInvestments();
  return useMutation({
    mutationFn: (entryId: string) => service.deleteInvestmentEntry(entryId),
    onSuccess: invalidate,
  });
}

export function useRestoreInvestmentEntry() {
  const service = useDataService();
  const invalidate = useInvalidateInvestments();
  return useMutation({
    mutationFn: (entryId: string) => service.restoreInvestmentEntry(entryId),
    onSuccess: invalidate,
  });
}

/**
 * Giá vàng hiện tại từ server (`GET /api/investment-prices`).
 * Trên Android (backend native), trả rỗng ngay để UI dùng giá đã đồng bộ trong overview.
 */
export function useInvestmentPrices() {
  const qc = useQueryClient();
  return useQuery(
    investmentPricesQueryOptions(qc, { canRefresh: canRefreshPrices }),
  );
}

/** Làm mới giá vàng từ server (`POST /api/investment-prices/refresh`). */
export function useRefreshInvestmentPrices() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<InvestmentPricesResponse> => {
      if (!canRefreshPrices) return { quotes: [] };
      return refreshInvestmentPrices();
    },
    onSuccess: async (res) => {
      if (!canRefreshPrices) return;
      qc.setQueryData(investmentPricesKey, res);
      await invalidateInvestmentQueries(qc);
      await qc.invalidateQueries({ queryKey: ["asset-prices"] });
    },
  });
}
