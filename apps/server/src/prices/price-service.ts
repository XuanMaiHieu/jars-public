import type { LocalDataService } from "@jars/core";
import { backfillPhuQuy } from "./backfill";
import {
  createPriceFetcher,
  type PriceFetcher,
  type PriceResult,
} from "./fetcher";
import { heldPhuQuyGoldProducts } from "./price-retention";
import type { FetchLike, PriceStore, Provider } from "./types";

export interface PriceService {
  status(): Promise<{ quotes: PriceResult[]; throttled?: true }>;
  refresh(): Promise<{ quotes: PriceResult[]; throttled?: true }>;
  ensureBackfill(): Promise<void>;
}

function vnDate(value: string): string {
  return new Date(Date.parse(value) + 7 * 60 * 60_000)
    .toISOString()
    .slice(0, 10);
}
function yesterday(now: Date): string {
  const vn = new Date(now.getTime() + 7 * 60 * 60_000);
  return new Date(
    Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate() - 1),
  )
    .toISOString()
    .slice(0, 10);
}

export function createPriceService(options: {
  service: Pick<LocalDataService, "listInvestments">;
  store: PriceStore;
  fetch: FetchLike;
  now: () => Date;
  btmcApiKey?: string;
  log?: (message: string) => void;
  sleep?: (ms: number) => Promise<void>;
  fetcher?: PriceFetcher;
}): PriceService {
  const { service, store, fetch, now, log } = options;
  const fetcher =
    options.fetcher ??
    createPriceFetcher({
      fetch,
      now,
      store,
      ...(log ? { log } : {}),
      ...(options.btmcApiKey ? { btmcApiKey: options.btmcApiKey } : {}),
    });
  let running: Promise<void> | undefined;
  let completedKey: string | undefined;

  async function providers(): Promise<Provider[]> {
    const positions = await service.listInvestments();
    const active = positions.filter(
      (position) => position.deletedAt === null && position.heldMilli > 0,
    );
    // Luôn lấy mọi tiệm đã cấu hình để form Mua điền sẵn giá cả khi chưa giữ vàng/bạc ở tiệm đó.
    const configured: Provider[] = options.btmcApiKey
      ? ["phuquy", "pnj", "btmc", "ancarat"]
      : ["phuquy", "pnj", "ancarat"];
    return [
      ...new Set<Provider>([...configured, ...active.map((p) => p.provider)]),
    ];
  }

  async function ensureBackfill(): Promise<void> {
    if (running) return running;
    const today = vnDate(now().toISOString());
    running = (async () => {
      let key = today;
      try {
        const to = yesterday(now());
        const positions = await service.listInvestments();
        const firstDates = positions
          .filter(
            (p) =>
              p.asset === "gold" &&
              p.deletedAt === null &&
              p.provider === "phuquy" &&
              p.heldMilli > 0 &&
              p.firstAt,
          )
          .map((p) => vnDate(p.firstAt ?? ""));
        const from = firstDates.sort()[0];
        const heldProducts = heldPhuQuyGoldProducts(positions);
        // Khoá theo (hôm nay, ngày bắt đầu, danh sách mã giữ): mua thêm mã/ngày mới sẽ bù lại ngay.
        key = `${today}:${from ?? "-"}:${heldProducts.join(",")}`;
        if (completedKey === key) return;
        if (heldProducts.length > 0 && from !== undefined && from <= to) {
          await backfillPhuQuy({
            fetch,
            store,
            from,
            to,
            products: heldProducts,
            sleep:
              options.sleep ??
              ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
          });
        }
        completedKey = key;
      } catch (error) {
        log?.(
          `backfill: ${error instanceof Error ? error.message.slice(0, 120) : "lỗi"}`,
        );
        completedKey = key;
      } finally {
        running = undefined;
      }
    })();
    return running;
  }

  return {
    async status() {
      void ensureBackfill();
      return fetcher.getQuotes({ providers: await providers() });
    },
    async refresh() {
      return fetcher.getQuotes({ providers: await providers(), force: true });
    },
    ensureBackfill,
  };
}
