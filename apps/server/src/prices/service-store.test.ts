import { LocalDataService } from "@jars/core";
import { describe, expect, it, vi } from "vitest";
import { openDatabase } from "../db";
import { createPriceStore } from "./service-store";

describe("PriceStore adapter", () => {
  it("saves daily rows, reports existence, chooses latest date/fetch, and notifies writes", async () => {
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
});
