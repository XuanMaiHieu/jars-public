import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalDataService } from "@jars/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { type OpenedDatabase, openDatabase } from "./db";
import type { PriceResult } from "./prices/fetcher";

let database: OpenedDatabase;
let dist: string;
let service: LocalDataService;

function makeApp(
  onWrite?: () => void,
  prices?: {
    status(): Promise<{ quotes: PriceResult[]; throttled?: true }>;
    refresh(): Promise<{ quotes: PriceResult[]; throttled?: true }>;
  },
) {
  service = new LocalDataService(database.db, { origin: "web" });
  return createApp({
    service,
    version: "t",
    pingDb: database.ping,
    clientDist: dist,
    ...(onWrite ? { onWrite } : {}),
    ...(prices ? { prices } : {}),
  });
}

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

async function json<T>(res: Response, status = 200): Promise<T> {
  expect(res.status).toBe(status);
  return (await res.json()) as T;
}

type Detail = {
  id: string;
  heldMilli: number;
  cost: number;
  realizedPnl: number;
  noPrice: boolean;
  entries: { id: string; kind: string }[];
};
type ErrorBody = { error: { code: string } };

beforeEach(() => {
  database = openDatabase(":memory:");
  dist = mkdtempSync(join(tmpdir(), "jars-dist-"));
  writeFileSync(join(dist, "index.html"), "<html>SPA</html>");
});

afterEach(() => {
  database.close();
  rmSync(dist, { recursive: true, force: true });
});

describe("investments routes (PRD-06, ADR 21)", () => {
  it("serves quote status and refresh, returns 503 when unavailable", async () => {
    const quotes: PriceResult[] = [{ provider: "phuquy", product: "ring" }];
    const prices = {
      status: vi.fn(async () => ({ quotes })),
      refresh: vi.fn(async () => ({ quotes, throttled: true as const })),
    };
    const app = makeApp(undefined, prices);
    expect(await (await app.request("/api/investment-prices")).json()).toEqual({
      quotes,
    });
    expect(
      await (
        await app.request("/api/investment-prices/refresh", { method: "POST" })
      ).json(),
    ).toEqual({ quotes, throttled: true });
    const unavailable = makeApp();
    const get = await unavailable.request("/api/investment-prices");
    expect(get.status).toBe(503);
    expect(await get.json()).toEqual({ error: "Chưa bật lấy giá" });
    expect(
      (
        await unavailable.request("/api/investment-prices/refresh", {
          method: "POST",
        })
      ).status,
    ).toBe(503);
  });

  it("positions + entries: writes trigger onWrite, failed writes and reads do not", async () => {
    const onWrite = vi.fn();
    const app = makeApp(onWrite);
    await json(
      await app.request(
        "/api/checkpoints",
        send("POST", { at: "2026-11-01T00:00:00+07:00", amount: 30_000_000 }),
      ),
      201,
    );
    const before = onWrite.mock.calls.length;

    const pos = await json<Detail>(
      await app.request("/api/investments", send("POST", { product: "ring" })),
      201,
    );
    expect(pos).toMatchObject({ heldMilli: 0, noPrice: true, entries: [] });
    // same product + shop twice → 400
    const dup = await app.request(
      "/api/investments",
      send("POST", { product: "ring" }),
    );
    expect(dup.status).toBe(400);

    let d = await json<Detail>(
      await app.request(
        `/api/investments/${pos.id}/entries`,
        send("POST", {
          kind: "buy",
          qtyMilli: 2_000,
          amount: 16_600_000,
          occurredAt: "2026-11-20T10:00:00+07:00",
        }),
      ),
      201,
    );
    expect(d).toMatchObject({ heldMilli: 2_000, cost: 16_600_000 });
    const buyId = d.entries[0]?.id ?? "";

    // selling more than held → 400 VALIDATION
    const over = await app.request(
      `/api/investments/${pos.id}/entries`,
      send("POST", {
        kind: "sell",
        qtyMilli: 2_500,
        amount: 1,
        occurredAt: "2026-11-21T10:00:00+07:00",
      }),
    );
    expect(over.status).toBe(400);
    expect(((await over.json()) as ErrorBody).error.code).toBe("VALIDATION");

    d = await json<Detail>(
      await app.request(
        `/api/investments/${pos.id}/entries`,
        send("POST", {
          kind: "sell",
          qtyMilli: 1_000,
          amount: 8_600_000,
          occurredAt: "2026-11-22T10:00:00+07:00",
        }),
      ),
      201,
    );
    expect(d).toMatchObject({
      heldMilli: 1_000,
      cost: 8_300_000,
      realizedPnl: 300_000,
    });
    const sellId = d.entries.find((e) => e.kind === "sell")?.id ?? "";

    // editing the buy below the later sell → 400
    const bad = await app.request(
      `/api/investment-entries/${buyId}`,
      send("PATCH", { qtyMilli: 500 }),
    );
    expect(bad.status).toBe(400);
    d = await json<Detail>(
      await app.request(
        `/api/investment-entries/${buyId}`,
        send("PATCH", { amount: 16_000_000 }),
      ),
    );
    expect(d.cost).toBe(8_000_000);
    d = await json<Detail>(
      await app.request(`/api/investment-entries/${sellId}`, {
        method: "DELETE",
      }),
    );
    expect(d.heldMilli).toBe(2_000);
    d = await json<Detail>(
      await app.request(`/api/investment-entries/${sellId}/restore`, {
        method: "POST",
      }),
    );
    expect(d.heldMilli).toBe(1_000);
    const renamed = await json<{ name: string }>(
      await app.request(
        `/api/investments/${pos.id}`,
        send("PATCH", { name: "Vàng cưới" }),
      ),
    );
    expect(renamed.name).toBe("Vàng cưới");
    const afterWrites = onWrite.mock.calls.length;
    // create, buy, sell, patch, delete, restore, rename
    expect(afterWrites - before).toBe(7);

    // reads never trigger onWrite
    expect(
      await json<unknown[]>(await app.request("/api/investments")),
    ).toEqual([expect.objectContaining({ id: pos.id, name: "Vàng cưới" })]);
    expect(
      (await json<Detail>(await app.request(`/api/investments/${pos.id}`)))
        .entries,
    ).toHaveLength(2);
    expect(
      await json<unknown[]>(
        await app.request("/api/investment-entries?month=2026-11"),
      ),
    ).toEqual([
      expect.objectContaining({ kind: "sell", balanceEffect: 8_600_000 }),
      expect.objectContaining({ kind: "buy", balanceEffect: -16_000_000 }),
    ]);
    expect(
      await json<{ investNet: number }>(
        await app.request("/api/summary?month=2026-11"),
      ),
    ).toMatchObject({ income: 0, expense: 0, investNet: -7_400_000 });
    expect(
      (
        await json<{ balance: number }>(
          await app.request("/api/balance?at=2026-11-30T00:00:00%2B07:00"),
        )
      ).balance,
    ).toBe(30_000_000 - 7_400_000);
    expect(onWrite.mock.calls.length).toBe(afterWrites);

    // delete + restore the position (writes)
    const del = await app.request(`/api/investments/${pos.id}`, {
      method: "DELETE",
    });
    expect(del.status).toBe(204);
    expect((await app.request(`/api/investments/${pos.id}`)).status).toBe(404);
    expect(
      (
        await json<Detail>(
          await app.request(`/api/investments/${pos.id}/restore`, {
            method: "POST",
          }),
        )
      ).entries,
    ).toHaveLength(2);
    expect(onWrite.mock.calls.length).toBe(afterWrites + 2);
  });

  it("overview, series and asset-prices (GET); bad query → 400", async () => {
    const onWrite = vi.fn();
    const app = makeApp(onWrite);
    await service.createCheckpoint({
      at: "2026-11-01T00:00:00+07:00",
      amount: 30_000_000,
    });
    const pos = await service.createInvestment({ product: "ring" });
    await service.addInvestmentEntry(pos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_000_000,
      occurredAt: "2026-11-20T10:00:00+07:00",
    });
    await service.upsertAssetPrice({
      provider: "phuquy",
      product: "ring",
      date: "2026-11-30",
      buy: 8_300_000,
      sell: 8_600_000,
      fetchedAt: "2026-11-30T10:15:00+07:00",
    });
    await service.upsertAssetPrice({
      provider: "pnj",
      product: "ring",
      date: "2026-11-30",
      buy: 8_200_000,
      sell: 8_500_000,
      fetchedAt: "2026-11-30T10:15:00+07:00",
    });

    const o = await json<{
      cash: number;
      investValue: number;
      totalAssets: number;
      positions: { value: number; noPrice: boolean }[];
    }>(await app.request("/api/investment-overview"));
    expect(o.positions).toEqual([
      expect.objectContaining({ noPrice: false, value: 8_300_000 }),
    ]);
    expect(o).toMatchObject({ cash: 22_000_000, investValue: 8_300_000 });
    expect(o.totalAssets).toBe(30_300_000);

    const s = await json<{ range: string; points: { total: number }[] }>(
      await app.request("/api/investment-series?range=all"),
    );
    expect(s.range).toBe("all");
    expect(s.points.at(-1)?.total).toBe(o.totalAssets);
    expect((await app.request("/api/investment-series?range=2w")).status).toBe(
      400,
    );
    expect((await app.request("/api/investment-series")).status).toBe(400);

    expect(
      await json<unknown[]>(
        await app.request("/api/asset-prices?provider=phuquy"),
      ),
    ).toEqual([
      expect.objectContaining({ provider: "phuquy", buy: 8_300_000 }),
    ]);
    expect(
      await json<unknown[]>(
        await app.request("/api/asset-prices?from=2026-12-01&product="),
      ),
    ).toEqual([]);
    expect(
      await json<unknown[]>(await app.request("/api/asset-prices")),
    ).toHaveLength(2);
    expect((await app.request("/api/asset-prices?provider=doji")).status).toBe(
      400,
    );
    expect(onWrite).not.toHaveBeenCalled();
  });
});
