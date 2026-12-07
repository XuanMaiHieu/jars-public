import { LocalDataService } from "@jars/core";
import { describe, expect, it, vi } from "vitest";
import { openDatabase } from "../db";
import { createPriceStore } from "./service-store";

describe("PriceStore adapter", () => {
  it("không ghi asset_prices và không gọi onWrite khi chưa nắm giữ, nhưng latest() vẫn trả quote từ RAM", async () => {
    const db = openDatabase(":memory:");
    const service = new LocalDataService(db.db, { origin: "web" });
    const onWrite = vi.fn();
    const store = createPriceStore({ service, onWrite });

    await store.saveDaily(
      {
        provider: "phuquy",
        product: "ring",
        buy: 13_000_000,
        sell: 13_100_000,
        fetchedAt: "2026-11-20T10:00:00.000Z",
      },
      "2026-11-20",
    );

    expect(await store.has("phuquy", "ring", "2026-11-20")).toBe(false);
    expect(await service.listAssetPrices()).toEqual([]);
    expect(await store.latest("phuquy", "ring")).toMatchObject({
      buy: 13_000_000,
      fetchedAt: "2026-11-20T10:00:00.000Z",
    });
    expect(onWrite).not.toHaveBeenCalled();
    db.close();
  });

  it("ghi asset_prices, báo has() và gọi onWrite khi đang nắm giữ (heldMilli > 0)", async () => {
    const db = openDatabase(":memory:");
    const service = new LocalDataService(db.db, { origin: "web" });
    const pos = await service.createInvestment({
      provider: "phuquy",
      product: "ring",
    });
    await service.addInvestmentEntry(pos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 13_100_000,
      occurredAt: "2026-11-19T10:00:00+07:00",
    });

    const onWrite = vi.fn();
    const store = createPriceStore({ service, onWrite });
    await store.saveDaily(
      {
        provider: "phuquy",
        product: "ring",
        buy: 13_000_000,
        sell: 13_100_000,
        fetchedAt: "2026-11-20T10:00:00.000Z",
      },
      "2026-11-20",
    );
    await store.saveDaily(
      {
        provider: "phuquy",
        product: "ring",
        buy: 13_100_000,
        sell: 13_200_000,
        fetchedAt: "2026-11-21T10:00:00.000Z",
      },
      "2026-11-21",
    );

    expect(await store.has("phuquy", "ring", "2026-11-20")).toBe(true);
    expect(await store.has("phuquy", "sjc", "2026-11-20")).toBe(false);
    expect(await store.latest("phuquy", "ring")).toMatchObject({
      buy: 13_100_000,
      fetchedAt: "2026-11-21T10:00:00.000Z",
    });
    expect(onWrite).toHaveBeenCalledTimes(2);
    db.close();
  });

  it("giữ nguyên lịch sử ngày cũ nhưng ngừng ghi ngày mới sau khi bán hết về heldMilli = 0", async () => {
    const db = openDatabase(":memory:");
    const service = new LocalDataService(db.db, { origin: "web" });
    const pos = await service.createInvestment({
      provider: "phuquy",
      product: "ring",
    });
    await service.addInvestmentEntry(pos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 13_100_000,
      occurredAt: "2026-11-19T10:00:00+07:00",
    });

    const onWrite = vi.fn();
    const store = createPriceStore({ service, onWrite });
    await store.saveDaily(
      {
        provider: "phuquy",
        product: "ring",
        buy: 13_000_000,
        sell: 13_100_000,
        fetchedAt: "2026-11-20T10:00:00.000Z",
      },
      "2026-11-20",
    );

    await service.addInvestmentEntry(pos.id, {
      kind: "sell",
      qtyMilli: 1_000,
      amount: 13_200_000,
      occurredAt: "2026-11-21T09:00:00+07:00",
    });

    await store.saveDaily(
      {
        provider: "phuquy",
        product: "ring",
        buy: 13_200_000,
        sell: 13_300_000,
        fetchedAt: "2026-11-21T10:00:00.000Z",
      },
      "2026-11-21",
    );

    expect(await store.has("phuquy", "ring", "2026-11-20")).toBe(true);
    expect(await store.has("phuquy", "ring", "2026-11-21")).toBe(false);
    expect(onWrite).toHaveBeenCalledTimes(1);
    db.close();
  });

  it("backfill ngày cũ với fetchedAt mới hơn không ghi đè latest() của ngày hôm nay", async () => {
    const db = openDatabase(":memory:");
    const service = new LocalDataService(db.db, { origin: "web" });
    const pos = await service.createInvestment({
      provider: "phuquy",
      product: "ring",
    });
    await service.addInvestmentEntry(pos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 13_000_000,
      occurredAt: "2026-11-19T10:00:00+07:00",
    });
    const store = createPriceStore({ service });

    await store.saveDaily(
      {
        provider: "phuquy",
        product: "ring",
        buy: 14_000_000,
        sell: 14_200_000,
        fetchedAt: "2026-12-06T01:00:00.000Z",
      },
      "2026-12-06",
    );
    await store.saveDaily(
      {
        provider: "phuquy",
        product: "ring",
        buy: 12_500_000,
        sell: 12_700_000,
        fetchedAt: "2026-12-06T02:00:00.000Z",
      },
      "2026-11-20",
    );

    expect(await store.latest("phuquy", "ring")).toMatchObject({
      buy: 14_000_000,
      sell: 14_200_000,
      fetchedAt: "2026-12-06T01:00:00.000Z",
    });
    db.close();
  });

  it("dừng ghi khi xoá mềm, ghi lại khi khôi phục và khi mua lại sau khi đã bán hết", async () => {
    const db = openDatabase(":memory:");
    const service = new LocalDataService(db.db, { origin: "web" });
    const pos = await service.createInvestment({
      provider: "phuquy",
      product: "ring",
    });
    await service.addInvestmentEntry(pos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 13_000_000,
      occurredAt: "2026-11-19T10:00:00+07:00",
    });
    const store = createPriceStore({ service });
    const q = (buy: number, day: number) => ({
      provider: "phuquy" as const,
      product: "ring" as const,
      buy,
      sell: buy + 100_000,
      fetchedAt: `2026-11-${String(day).padStart(2, "0")}T10:00:00.000Z`,
    });

    await store.saveDaily(q(13_100_000, 20), "2026-11-20");
    await service.deleteInvestment(pos.id);
    await store.saveDaily(q(13_200_000, 21), "2026-11-21");
    await service.restoreInvestment(pos.id);
    await store.saveDaily(q(13_300_000, 22), "2026-11-22");
    await service.addInvestmentEntry(pos.id, {
      kind: "sell",
      qtyMilli: 1_000,
      amount: 13_400_000,
      occurredAt: "2026-11-23T09:00:00+07:00",
    });
    await store.saveDaily(q(13_400_000, 23), "2026-11-23");
    await service.addInvestmentEntry(pos.id, {
      kind: "buy",
      qtyMilli: 500,
      amount: 6_750_000,
      occurredAt: "2026-11-24T09:00:00+07:00",
    });
    await store.saveDaily(q(13_500_000, 24), "2026-11-24");

    expect(await store.has("phuquy", "ring", "2026-11-20")).toBe(true);
    expect(await store.has("phuquy", "ring", "2026-11-21")).toBe(false);
    expect(await store.has("phuquy", "ring", "2026-11-22")).toBe(true);
    expect(await store.has("phuquy", "ring", "2026-11-23")).toBe(false);
    expect(await store.has("phuquy", "ring", "2026-11-24")).toBe(true);
    db.close();
  });
});
