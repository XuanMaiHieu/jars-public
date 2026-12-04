import { JarsError } from "@jars/core";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { NetworkError } from "./errors";
import {
  fetchInvestmentPrices,
  investmentPricesQueryOptions,
  refreshInvestmentPrices,
  refreshPricesToastAction,
} from "./price-api";

describe("price-api", () => {
  it("fetchInvestmentPrices gọi GET /api/investment-prices và parse quotes", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          quotes: [
            {
              provider: "phuquy",
              product: "ring",
              quote: {
                provider: "phuquy",
                product: "ring",
                buy: 13_650_000,
                sell: 14_050_000,
                fetchedAt: "2026-12-01T07:20:00Z",
                sourceTime: "2026-12-01T07:20:00.000Z",
              },
            },
            {
              provider: "pnj",
              product: "sjc",
              stale: true,
              error: "timeout",
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const res = await fetchInvestmentPrices({
      baseUrl: "http://localhost:8787/",
      fetch: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:8787/api/investment-prices",
      { method: "GET" },
    );
    expect(res.quotes).toHaveLength(2);
    expect(res.quotes[0]?.quote).toEqual({
      provider: "phuquy",
      product: "ring",
      buy: 13_650_000,
      sell: 14_050_000,
      fetchedAt: "2026-12-01T07:20:00Z",
      sourceTime: "2026-12-01T07:20:00.000Z",
    });
    expect(res.quotes[1]).toEqual({
      provider: "pnj",
      product: "sjc",
      stale: true,
      error: "timeout",
    });
  });

  it("parse quote bạc của Ancarat và Phú Quý", async () => {
    const item = (
      provider: string,
      product: string,
      buy: number,
      sell: number,
    ) => ({
      provider,
      product,
      quote: {
        provider,
        product,
        buy,
        sell,
        fetchedAt: "2026-12-01T05:30:00Z",
      },
    });
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          quotes: [
            item("ancarat", "silver_1kg", 1_478_775, 1_535_603),
            item("phuquy", "silver_1l", 1_538_000, 1_586_000),
            item("zzz", "silver_1l", 1, 2),
          ],
        }),
        { status: 200 },
      ),
    );
    const res = await fetchInvestmentPrices({
      baseUrl: "http://localhost:8787",
      fetch: mockFetch,
    });
    expect(res.quotes.map((q) => `${q.provider}:${q.product}`)).toEqual([
      "ancarat:silver_1kg",
      "phuquy:silver_1l",
    ]);
    expect(res.quotes[0]?.quote?.sell).toBe(1_535_603);
  });

  it("refreshInvestmentPrices gọi POST /api/investment-prices/refresh và giữ cờ throttled", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          quotes: [],
          throttled: true,
        }),
        { status: 200 },
      ),
    );

    const res = await refreshInvestmentPrices({
      baseUrl: "http://localhost:8787",
      fetch: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:8787/api/investment-prices/refresh",
      { method: "POST" },
    );
    expect(res).toEqual({ quotes: [], throttled: true });
  });

  it("map lỗi HTTP sang JarsError và lỗi mạng sang NetworkError", async () => {
    const errFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: "VALIDATION", message: "Yêu cầu không hợp lệ" },
        }),
        { status: 400 },
      ),
    );
    await expect(
      fetchInvestmentPrices({
        baseUrl: "http://localhost:8787",
        fetch: errFetch,
      }),
    ).rejects.toBeInstanceOf(JarsError);

    const netFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error("boom"));
    await expect(
      refreshInvestmentPrices({
        baseUrl: "http://localhost:8787",
        fetch: netFetch,
      }),
    ).rejects.toBeInstanceOf(NetworkError);
  });

  it("investmentPricesQueryOptions chỉ retry 1 lần khi lỗi (503 / mất mạng)", async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    });
    const fetchPrices = vi
      .fn<() => Promise<{ quotes: [] }>>()
      .mockRejectedValue(new JarsError("INTERNAL", "Chưa bật lấy giá"));

    const opts = investmentPricesQueryOptions(qc, {
      canRefresh: true,
      fetchPrices,
    });
    expect(opts.retry).toBe(1);
    await expect(qc.fetchQuery(opts)).rejects.toBeInstanceOf(JarsError);
    expect(fetchPrices).toHaveBeenCalledTimes(2);
  });

  it("investmentPricesQueryOptions trả rỗng và không gọi mạng khi canRefresh = false", async () => {
    const qc = new QueryClient();
    const fetchPrices = vi.fn<() => Promise<{ quotes: [] }>>();
    const res = await qc.fetchQuery(
      investmentPricesQueryOptions(qc, { canRefresh: false, fetchPrices }),
    );
    expect(res).toEqual({ quotes: [] });
    expect(fetchPrices).not.toHaveBeenCalled();
  });

  it("refreshPricesToastAction không hiện toast khi canRefresh = false", () => {
    expect(refreshPricesToastAction(false, { quotes: [] })).toBe("none");
    expect(
      refreshPricesToastAction(true, { quotes: [], throttled: true }),
    ).toBe("throttled");
    expect(refreshPricesToastAction(true, { quotes: [] })).toBe("updated");
  });
});
