import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  JarsError,
  LocalDataService,
  type SearchResult,
  type SyncResult,
} from "@jars/core";
import { jars } from "@jars/db";
import { hc } from "hono/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AppType, createApp } from "./app";
import { type OpenedDatabase, openDatabase } from "./db";

let database: OpenedDatabase;
let dist: string;

function makeApp(opts?: {
  syncRunner?: ConstructorParameters<typeof LocalDataService>[1]["syncRunner"];
  pingDb?: () => void;
  clientDist?: string;
  corsOrigins?: string[];
  onWrite?: () => void;
  now?: () => string;
}) {
  const service = new LocalDataService(database.db, {
    origin: "web",
    ...(opts?.now ? { now: opts.now } : {}),
    ...(opts?.syncRunner ? { syncRunner: opts.syncRunner } : {}),
  });
  return createApp({
    service,
    version: "1.2.3",
    pingDb: opts?.pingDb ?? database.ping,
    clientDist: opts?.clientDist ?? dist,
    ...(opts?.corsOrigins ? { corsOrigins: opts.corsOrigins } : {}),
    ...(opts?.onWrite ? { onWrite: opts.onWrite } : {}),
  });
}

type App = ReturnType<typeof makeApp>;
type ErrorBody = {
  error: { code: string; message: string; details: unknown };
};

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const VALIDATION_VI = "Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.";

async function createCategory(app: App, name = "Ăn uống", type = "expense") {
  const res = await app.request(
    "/api/categories",
    send("POST", { name, type }),
  );
  expect(res.status).toBe(201);
  return (await res.json()) as { id: string; name: string; type: string };
}

async function createTx(app: App, categoryId: string, amount = 50000) {
  const res = await app.request(
    "/api/transactions",
    send("POST", {
      occurredAt: "2026-11-15T12:00:00+07:00",
      categoryId,
      amount,
      note: "phở",
    }),
  );
  expect(res.status).toBe(201);
  return (await res.json()) as { id: string; amount: number };
}

beforeEach(() => {
  database = openDatabase(":memory:");
  dist = mkdtempSync(join(tmpdir(), "jars-dist-"));
  writeFileSync(join(dist, "index.html"), "<html>SPA</html>");
  mkdirSync(join(dist, "_expo", "static", "js"), { recursive: true });
  writeFileSync(join(dist, "_expo", "static", "js", "app-abc123.js"), "1;");
  writeFileSync(join(dist, "favicon.ico"), "ico");
});

afterEach(() => {
  database.close();
  rmSync(dist, { recursive: true, force: true });
});

describe("health", () => {
  it("reports ok with version and db", async () => {
    const res = await makeApp().request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: "1.2.3", db: "ok" });
  });

  it("reports 503 when the db ping fails", async () => {
    const app = makeApp({
      pingDb: () => {
        throw new Error("boom");
      },
    });
    const res = await app.request("/api/health");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      ok: false,
      version: "1.2.3",
      db: "error",
    });
  });
});

describe("categories", () => {
  it("creates, lists, updates and soft-deletes", async () => {
    const app = makeApp();
    const cat = await createCategory(app);
    expect(cat.name).toBe("Ăn uống");

    const list = await app.request("/api/categories");
    expect(((await list.json()) as unknown[]).length).toBe(1);

    const patched = await app.request(
      `/api/categories/${cat.id}`,
      send("PATCH", { name: "Ăn ngoài" }),
    );
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as { name: string }).name).toBe("Ăn ngoài");

    const del = await app.request(`/api/categories/${cat.id}`, {
      method: "DELETE",
    });
    expect(del.status).toBe(204);

    const visible = await app.request("/api/categories");
    expect(await visible.json()).toEqual([]);
    const all = await app.request("/api/categories?includeDeleted=true");
    expect(((await all.json()) as unknown[]).length).toBe(1);
  });

  it("returns 400 with a Vietnamese message on invalid input", async () => {
    const res = await makeApp().request(
      "/api/categories",
      send("POST", { name: "", type: "nope" }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as ErrorBody;
    expect(body.error.code).toBe("VALIDATION");
    expect(body.error.message).toBe(VALIDATION_VI);
    expect(body.error.details).not.toBeNull();
  });

  it("returns 400 for a non-JSON body", async () => {
    const res = await makeApp().request("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "not json {",
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as ErrorBody;
    expect(body.error.code).toBe("VALIDATION");
  });

  it("returns 409 DUPLICATE_NAME", async () => {
    const app = makeApp();
    await createCategory(app);
    const res = await app.request(
      "/api/categories",
      send("POST", { name: "Ăn uống", type: "expense" }),
    );
    expect(res.status).toBe(409);
    expect(((await res.json()) as ErrorBody).error.code).toBe("DUPLICATE_NAME");
  });

  it("returns 409 CATEGORY_TYPE_LOCKED when changing type of a used category", async () => {
    const app = makeApp();
    const cat = await createCategory(app);
    await createTx(app, cat.id);
    const res = await app.request(
      `/api/categories/${cat.id}`,
      send("PATCH", { type: "income" }),
    );
    expect(res.status).toBe(409);
    expect(((await res.json()) as ErrorBody).error.code).toBe(
      "CATEGORY_TYPE_LOCKED",
    );
  });

  it("returns 404 NOT_FOUND for an unknown category", async () => {
    const res = await makeApp().request(
      "/api/categories/00000000-0000-4000-8000-000000000999",
      send("PATCH", { name: "x" }),
    );
    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorBody;
    expect(body.error.code).toBe("NOT_FOUND");
    expect(body.error.message).toBe("Không tìm thấy dữ liệu.");
  });
});

describe("transactions", () => {
  it("creates, lists by month, summarises, updates and deletes", async () => {
    const app = makeApp();
    const food = await createCategory(app);
    const salary = await createCategory(app, "Lương", "income");
    const tx = await createTx(app, food.id, 50000);
    await app.request(
      "/api/transactions",
      send("POST", {
        occurredAt: "2026-11-01T08:00:00+07:00",
        categoryId: salary.id,
        amount: 200000,
        note: null,
      }),
    );

    const list = await app.request("/api/transactions?month=2026-11");
    expect(list.status).toBe(200);
    const items = (await list.json()) as {
      id: string;
      category: { name: string };
    }[];
    expect(items).toHaveLength(2);
    expect(items[0]?.category.name).toBe("Ăn uống");

    const other = await app.request("/api/transactions?month=2026-10");
    expect(await other.json()).toEqual([]);

    const noCheckpoint = {
      opening: null,
      closing: null,
      adjustments: 0,
      projected: false,
      startCheckpoint: null,
      loanNet: 0,
      investNet: 0,
    };
    const summary = await app.request("/api/summary?month=2026-11");
    expect(await summary.json()).toEqual({
      income: 200000,
      expense: 50000,
      balance: 150000,
      ...noCheckpoint,
    });

    const patched = await app.request(
      `/api/transactions/${tx.id}`,
      send("PATCH", { amount: 70000 }),
    );
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as { amount: number }).amount).toBe(70000);

    const del = await app.request(`/api/transactions/${tx.id}`, {
      method: "DELETE",
    });
    expect(del.status).toBe(204);
    const after = await app.request("/api/summary?month=2026-11");
    expect(await after.json()).toEqual({
      income: 200000,
      expense: 0,
      balance: 200000,
      ...noCheckpoint,
    });
  });

  it("returns 400 for a missing/invalid month and invalid body", async () => {
    const app = makeApp();
    expect((await app.request("/api/transactions")).status).toBe(400);
    expect((await app.request("/api/summary?month=2026-13")).status).toBe(400);
    const badBody = await app.request(
      "/api/transactions",
      send("POST", { amount: 1.5 }),
    );
    expect(badBody.status).toBe(400);
    expect(((await badBody.json()) as ErrorBody).error.message).toBe(
      VALIDATION_VI,
    );
  });

  it("returns 404 for an unknown transaction", async () => {
    const id = "00000000-0000-4000-8000-000000000999";
    const app = makeApp();
    const patch = await app.request(
      `/api/transactions/${id}`,
      send("PATCH", { amount: 5 }),
    );
    expect(patch.status).toBe(404);
    const del = await app.request(`/api/transactions/${id}`, {
      method: "DELETE",
    });
    expect(del.status).toBe(404);
  });
});

describe("checkpoints and balance (ADR 17)", () => {
  it("creates, lists by month, updates, deletes; balance and summary follow", async () => {
    const app = makeApp();
    const salary = await createCategory(app, "Lương", "income");
    await app.request(
      "/api/transactions",
      send("POST", {
        occurredAt: "2026-11-05T09:00:00+07:00",
        categoryId: salary.id,
        amount: 13_083_000,
        note: null,
      }),
    );
    const created = await app.request(
      "/api/checkpoints",
      send("POST", { at: "2026-10-31T17:00:00Z", amount: 134_137_924 }),
    );
    expect(created.status).toBe(201);
    const c = (await created.json()) as { id: string; at: string };
    expect(c.at).toBe("2026-11-01T00:00:00+07:00");

    const nov = await app.request("/api/checkpoints?month=2026-11");
    expect(await nov.json()).toMatchObject([
      { id: c.id, amount: 134_137_924, adjustment: null },
    ]);
    expect(
      await (await app.request("/api/checkpoints?month=2026-10")).json(),
    ).toEqual([]);
    expect(await (await app.request("/api/checkpoints")).json()).toHaveLength(
      1,
    );

    const at = encodeURIComponent("2026-11-30T00:00:00+07:00");
    const bal = await app.request(`/api/balance?at=${at}`);
    expect(await bal.json()).toMatchObject({
      balance: 147_220_924,
      checkpoint: { id: c.id },
    });
    expect((await app.request("/api/balance")).status).toBe(200);

    const sum = await app.request("/api/summary?month=2026-11");
    expect(await sum.json()).toMatchObject({
      income: 13_083_000,
      opening: null,
      closing: 147_220_924,
      adjustments: 0,
      startCheckpoint: {
        at: "2026-11-01T00:00:00+07:00",
        amount: 134_137_924,
      },
    });

    const patched = await app.request(
      `/api/checkpoints/${c.id}`,
      send("PATCH", { amount: -1 }),
    );
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as { amount: number }).amount).toBe(-1);

    const del = await app.request(`/api/checkpoints/${c.id}`, {
      method: "DELETE",
    });
    expect(del.status).toBe(204);
    expect(await (await app.request(`/api/balance?at=${at}`)).json()).toEqual({
      balance: null,
      checkpoint: null,
    });
  });

  it("400 on invalid input / month / at, 404 on unknown id", async () => {
    const app = makeApp();
    const bad = await app.request(
      "/api/checkpoints",
      send("POST", { at: "2026-11-01", amount: 1.5 }),
    );
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as ErrorBody).error.message).toBe(VALIDATION_VI);
    expect((await app.request("/api/checkpoints?month=11-2026")).status).toBe(
      400,
    );
    expect((await app.request("/api/balance?at=hom-nay")).status).toBe(400);
    const missing = await app.request(
      "/api/checkpoints/00000000-0000-4000-8000-000000000999",
      { method: "DELETE" },
    );
    expect(missing.status).toBe(404);
  });
});

describe("category usage and restore", () => {
  it("GET /api/categories/usage counts live transactions per category", async () => {
    const app = makeApp();
    const a = await createCategory(app, "A");
    const b = await createCategory(app, "B");
    await createTx(app, a.id);
    await createTx(app, a.id);
    const gone = await createTx(app, b.id);
    await app.request(`/api/transactions/${gone.id}`, { method: "DELETE" });
    const res = await app.request("/api/categories/usage");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ categoryId: a.id, count: 2 }]);
  });

  it("POST /api/transactions/:id/restore undoes a delete with the same id", async () => {
    const app = makeApp();
    const c = await createCategory(app);
    const tx = await createTx(app, c.id, 40000);
    await app.request(`/api/transactions/${tx.id}`, { method: "DELETE" });
    const res = await app.request(`/api/transactions/${tx.id}/restore`, {
      method: "POST",
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: tx.id,
      amount: 40000,
      deletedAt: null,
    });
    const sum = await app.request("/api/summary?month=2026-11");
    expect(((await sum.json()) as { expense: number }).expense).toBe(40000);
  });

  it("restore of an unknown id is 404", async () => {
    const app = makeApp();
    const res = await app.request(
      "/api/transactions/00000000-0000-4000-8000-000000000999/restore",
      { method: "POST" },
    );
    expect(res.status).toBe(404);
    expect(((await res.json()) as ErrorBody).error.code).toBe("NOT_FOUND");
  });
});

describe("sync", () => {
  it("reports not configured and rejects syncing", async () => {
    const app = makeApp();
    const status = await app.request("/api/sync/status");
    expect(status.status).toBe(200);
    expect(((await status.json()) as { configured: boolean }).configured).toBe(
      false,
    );

    const run = await app.request("/api/sync", { method: "POST" });
    expect(run.status).toBe(409);
    expect(((await run.json()) as ErrorBody).error.code).toBe(
      "SYNC_NOT_CONFIGURED",
    );
  });

  it("delegates to a sync runner when present", async () => {
    const result: SyncResult = {
      ok: true,
      startedAt: "2026-11-15T00:00:00.000Z",
      pulled: 1,
      pushed: 2,
      conflicts: 0,
      durationMs: 5,
      errorCode: null,
      error: null,
    };
    const app = makeApp({
      syncRunner: {
        run: async () => result,
        status: () => ({
          configured: true,
          running: false,
          lastSyncAt: result.startedAt,
          lastResult: result,
          recentLogs: [],
        }),
      },
    });
    const run = await app.request("/api/sync", { method: "POST" });
    expect(run.status).toBe(200);
    expect(await run.json()).toEqual(result);
    const status = await app.request("/api/sync/status");
    expect(((await status.json()) as { configured: boolean }).configured).toBe(
      true,
    );
  });
});

describe("errors", () => {
  it("maps unknown errors to 500 INTERNAL without leaking details", async () => {
    const app = makeApp({
      syncRunner: {
        run: async () => {
          throw new Error("secret stack detail");
        },
        status: () => {
          throw new Error("secret stack detail");
        },
      },
    });
    const res = await app.request("/api/sync", { method: "POST" });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("secret");
    expect(JSON.parse(text)).toEqual({
      error: {
        code: "INTERNAL",
        message: "Đã xảy ra lỗi. Vui lòng thử lại.",
        details: null,
      },
    });
  });

  it("returns a JSON 404 (not index.html) for unknown /api paths", async () => {
    const app = makeApp();
    for (const [method, path] of [
      ["GET", "/api/unknown"],
      ["POST", "/api/unknown"],
      ["GET", "/api"],
    ] as const) {
      const res = await app.request(path, { method });
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(((await res.json()) as ErrorBody).error.code).toBe("NOT_FOUND");
    }
  });
});

describe("Hono RPC types", () => {
  it("gives a typed client over AppType", async () => {
    const app = makeApp();
    const client = hc<AppType>("http://localhost", {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        app.request(
          input instanceof Request ? input : new Request(input, init),
        ),
    });
    const res = await client.api.health.$get();
    const body = await res.json();
    expect(body.db).toBe("ok");
    const list = await client.api.transactions.$get({
      query: { month: "2026-11" },
    });
    expect(list.status).toBe(200);
  });
});

describe("static site", () => {
  it("serves index.html at / with no-cache", async () => {
    const res = await makeApp().request("/");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<html>SPA</html>");
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(res.headers.get("content-type")).toContain("text/html");
  });

  it("falls back to index.html for client routes", async () => {
    const app = makeApp();
    const res = await app.request("/cai-dat");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<html>SPA</html>");
    const nested = await app.request("/giao-dich/abc/sua");
    expect(await nested.text()).toBe("<html>SPA</html>");
  });

  it("serves hashed assets with a long immutable cache", async () => {
    const res = await makeApp().request("/_expo/static/js/app-abc123.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
    expect(res.headers.get("content-type")).toContain("javascript");
  });

  it("serves other files without long caching and 404s missing assets", async () => {
    const app = makeApp();
    const ico = await app.request("/favicon.ico");
    expect(ico.status).toBe(200);
    expect(ico.headers.get("cache-control")).toBe("no-cache");
    expect((await app.request("/nope.js")).status).toBe(404);
  });

  it("serves the web app manifest with the manifest content type", async () => {
    writeFileSync(join(dist, "manifest.webmanifest"), '{"name":"Jars"}');
    const res = await makeApp().request("/manifest.webmanifest");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain(
      "application/manifest+json",
    );
    expect(await res.json()).toEqual({ name: "Jars" });
  });

  it("does not escape the dist directory", async () => {
    const res = await makeApp().request("/..%2f..%2fpackage.json");
    expect(await res.text()).not.toContain("@jars");
  });

  it("returns 503 text when dist is missing", async () => {
    const app = makeApp({ clientDist: join(dist, "does-not-exist") });
    const res = await app.request("/");
    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toContain("pnpm build:web");
    expect((await app.request("/api/health")).status).toBe(200);
  });
});

describe("CORS (dev only)", () => {
  it("adds CORS headers only for configured origins", async () => {
    const withCors = makeApp({ corsOrigins: ["http://localhost:8081"] });
    const res = await withCors.request("/api/health", {
      headers: { Origin: "http://localhost:8081" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "http://localhost:8081",
    );
    const res2 = await makeApp().request("/api/health", {
      headers: { Origin: "http://localhost:8081" },
    });
    expect(res2.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("onWrite hook (sync scheduler trigger)", () => {
  it("fires after successful writes only", async () => {
    const onWrite = vi.fn();
    const app = makeApp({ onWrite });
    const cat = await createCategory(app);
    expect(onWrite).toHaveBeenCalledTimes(1);
    await createTx(app, cat.id);
    expect(onWrite).toHaveBeenCalledTimes(2);
    expect(
      (
        await app.request(
          `/api/categories/${cat.id}`,
          send("PATCH", { name: "Ăn" }),
        )
      ).status,
    ).toBe(200);
    expect(onWrite).toHaveBeenCalledTimes(3);
    const cp = await app.request(
      "/api/checkpoints",
      send("POST", { at: "2026-11-01T00:00:00+07:00", amount: 1 }),
    );
    expect(cp.status).toBe(201);
    expect(onWrite).toHaveBeenCalledTimes(4);
    const { id } = (await cp.json()) as { id: string };
    await app.request(`/api/checkpoints/${id}`, { method: "DELETE" });
    expect(onWrite).toHaveBeenCalledTimes(5);

    // reads, sync, failed writes: no trigger
    await app.request("/api/checkpoints");
    await app.request("/api/balance");
    await app.request("/api/transactions?month=2026-11");
    await app.request("/api/sync/status");
    await app.request("/api/sync", { method: "POST" });
    const bad = await app.request(
      "/api/categories",
      send("POST", { name: "" }),
    );
    expect(bad.status).toBe(400);
    expect(onWrite).toHaveBeenCalledTimes(5);

    // budgets & loans trigger onWrite; /budgets/suggest (read) does not
    const b = await app.request(
      "/api/budgets",
      send("POST", {
        name: "B",
        period: "month",
        scope: "all",
        startDate: "2026-11-01",
        amount: 100_000,
      }),
    );
    expect(b.status).toBe(201);
    const bId = ((await b.json()) as { id: string }).id;
    expect(onWrite).toHaveBeenCalledTimes(6);
    await app.request("/api/budgets/order", send("PUT", { ids: [bId] }));
    expect(onWrite).toHaveBeenCalledTimes(7);
    await app.request(
      "/api/budgets/suggest",
      send("POST", { scope: "all", period: "month" }),
    );
    expect(onWrite).toHaveBeenCalledTimes(7);
    await app.request(
      "/api/loans",
      send("POST", {
        direction: "lend",
        person: "A",
        amount: 50_000,
        occurredAt: "2026-11-10T10:00:00+07:00",
      }),
    );
    expect(onWrite).toHaveBeenCalledTimes(8);
  });

  it("a throwing hook does not fail the request", async () => {
    const app = makeApp({
      onWrite: () => {
        throw new Error("x");
      },
    });
    await createCategory(app);
  });
});

describe("GET /api/stats", () => {
  it("returns stats for the period containing anchor; 400 on bad query", async () => {
    const app = makeApp();
    const cat = await createCategory(app);
    await createTx(app, cat.id, 50000); // 2026-11-15
    const res = await app.request("/api/stats?period=month&anchor=2026-11-20");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      range: { from: string; to: string };
      buckets: unknown[];
      totals: { expense: number; expenseCount: number };
      topExpense: { categoryId: string; amount: number; count: number }[];
    };
    expect(body.range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(body.buckets).toHaveLength(30);
    expect(body.totals.expense).toBe(50000);
    expect(body.topExpense).toEqual([
      { categoryId: cat.id, amount: 50000, count: 1 },
    ]);

    expect((await app.request("/api/stats")).status).toBe(400);
    expect(
      (await app.request("/api/stats?period=day&anchor=2026-11-20")).status,
    ).toBe(400);
    expect(
      (await app.request("/api/stats?period=week&anchor=2026-02-30")).status,
    ).toBe(400);
  });
});

describe("budgets (PRD-04)", () => {
  const UNKNOWN_ID = "00000000-0000-4000-8000-000000000999";
  // Dữ liệu mẫu cố định tháng 9–11/2026: ghim đồng hồ vào giữa tháng 11 để test không hỏng khi sang tháng.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-20T12:00:00+07:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("full CRUD, restore, reorder, suggest, and unbudgeted", async () => {
    // Pinned "now" (18/11/2026): the suggestion uses the full months before
    // the current one, so the real clock (from 12/2026) changed the median.
    const app = makeApp({
      now: () => new Date(Date.UTC(2026, 10, 18, 5)).toISOString(),
    });
    const food = await createCategory(app, "Ăn uống", "expense");
    const travel = await createCategory(app, "Đi lại", "expense");

    // Historical expenses in Sep/Oct 2026 for suggest
    for (const [m, amt] of [
      ["2026-09", 410_000],
      ["2026-10", 510_000],
    ] as const) {
      await app.request(
        "/api/transactions",
        send("POST", {
          occurredAt: `${m}-10T12:00:00+07:00`,
          categoryId: food.id,
          amount: amt,
          note: null,
        }),
      );
    }
    // Current Nov expenses
    await createTx(app, food.id, 150_000);
    await createTx(app, travel.id, 80_000);

    // Suggest before budgets exist (median of [410k, 510k] = 460k -> rounded up to 500k)
    const suggest = await app.request(
      "/api/budgets/suggest",
      send("POST", {
        scope: "include",
        categoryIds: [food.id],
        period: "month",
      }),
    );
    expect(suggest.status).toBe(200);
    expect(await suggest.json()).toEqual({ amount: 500_000 });

    const suggestCustom = await app.request(
      "/api/budgets/suggest",
      send("POST", { scope: "all", categoryIds: [], period: "custom" }),
    );
    expect(suggestCustom.status).toBe(200);
    expect(await suggestCustom.json()).toEqual({ amount: null });

    // Create two budgets
    const b1Res = await app.request(
      "/api/budgets",
      send("POST", {
        name: "Ăn uống",
        period: "month",
        scope: "include",
        categoryIds: [food.id],
        startDate: "2026-11-01",
        amount: 1_000_000,
      }),
    );
    expect(b1Res.status).toBe(201);
    const b1 = (await b1Res.json()) as { id: string; name: string };

    const b2Res = await app.request(
      "/api/budgets",
      send("POST", {
        name: "Tổng chi",
        period: "month",
        scope: "all",
        startDate: "2026-11-01",
        amount: 3_000_000,
      }),
    );
    expect(b2Res.status).toBe(201);
    const b2 = (await b2Res.json()) as { id: string };

    // List with anchor
    const list = await app.request("/api/budgets?anchor=2026-11-15");
    expect(list.status).toBe(200);
    const views = (await list.json()) as { id: string; spent: number }[];
    expect(views.map((v) => v.id)).toEqual([b1.id, b2.id]);
    expect(views[0]?.spent).toBe(150_000);
    expect(views[1]?.spent).toBe(230_000);

    // Get detail
    const detail = await app.request(`/api/budgets/${b1.id}?anchor=2026-11-15`);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      id: b1.id,
      spent: 150_000,
      resolvedCategoryIds: [food.id],
    });

    // Reorder [b2, b1]
    const order = await app.request(
      "/api/budgets/order",
      send("PUT", { ids: [b2.id, b1.id] }),
    );
    expect(order.status).toBe(204);
    const reordered = (await (
      await app.request("/api/budgets?anchor=2026-11-15")
    ).json()) as { id: string }[];
    expect(reordered.map((v) => v.id)).toEqual([b2.id, b1.id]);

    // Patch b1
    const patched = await app.request(
      `/api/budgets/${b1.id}`,
      send("PATCH", { name: "Ăn ngoài", amount: 1_200_000 }),
    );
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as { name: string }).name).toBe("Ăn ngoài");

    // Delete b2 (the `all` budget) so `travel` becomes unbudgeted
    const del = await app.request(`/api/budgets/${b2.id}`, {
      method: "DELETE",
    });
    expect(del.status).toBe(204);

    const unbudgeted = await app.request(
      "/api/budgets-unbudgeted?anchor=2026-11-15",
    );
    expect(unbudgeted.status).toBe(200);
    expect(await unbudgeted.json()).toEqual({
      amount: 80_000,
      categories: [{ categoryId: travel.id, amount: 80_000 }],
    });

    // Restore b2
    const restored = await app.request(`/api/budgets/${b2.id}/restore`, {
      method: "POST",
    });
    expect(restored.status).toBe(200);
    expect(
      ((await restored.json()) as { deletedAt: string | null }).deletedAt,
    ).toBeNull();
    expect(
      await (
        await app.request("/api/budgets-unbudgeted?anchor=2026-11-15")
      ).json(),
    ).toEqual({ amount: 0, categories: [] });
  });

  it("returns 400 VALIDATION and 404 NOT_FOUND across budget routes", async () => {
    const app = makeApp();
    const bRes = await app.request(
      "/api/budgets",
      send("POST", {
        name: "Test",
        period: "month",
        scope: "all",
        startDate: "2026-11-01",
        amount: 500_000,
      }),
    );
    const b = (await bRes.json()) as { id: string };

    // 400 VALIDATION
    for (const [method, path, body] of [
      ["GET", "/api/budgets?anchor=2026-02-30", undefined],
      ["GET", `/api/budgets/${b.id}?anchor=bad`, undefined],
      ["GET", "/api/budgets-unbudgeted?anchor=bad", undefined],
      [
        "POST",
        "/api/budgets",
        {
          name: "X",
          period: "month",
          scope: "include",
          categoryIds: [],
          startDate: "2026-11-01",
          amount: 100_000,
        },
      ],
      ["PATCH", `/api/budgets/${b.id}`, { amount: -10 }],
      ["PUT", "/api/budgets/order", { ids: ["not-a-uuid"] }],
      ["PUT", "/api/budgets/order", ["not-an-object"]],
      [
        "POST",
        "/api/budgets/suggest",
        { scope: "include", categoryIds: [], period: "month" },
      ],
    ] as const) {
      const res = await app.request(
        path,
        body === undefined ? { method } : send(method, body),
      );
      expect(res.status, `${method} ${path}`).toBe(400);
      expect(((await res.json()) as ErrorBody).error.code).toBe("VALIDATION");
    }

    // 404 NOT_FOUND
    for (const [method, path, body] of [
      ["GET", `/api/budgets/${UNKNOWN_ID}`, undefined],
      ["PATCH", `/api/budgets/${UNKNOWN_ID}`, { name: "x" }],
      ["DELETE", `/api/budgets/${UNKNOWN_ID}`, undefined],
      ["POST", `/api/budgets/${UNKNOWN_ID}/restore`, undefined],
      ["PUT", "/api/budgets/order", { ids: [UNKNOWN_ID] }],
    ] as const) {
      const res = await app.request(
        path,
        body === undefined ? { method } : send(method, body),
      );
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(((await res.json()) as ErrorBody).error.code).toBe("NOT_FOUND");
    }
  });
});

describe("loans (PRD-05)", () => {
  const UNKNOWN_ID = "00000000-0000-4000-8000-000000000999";

  it("end-to-end: create -> partial repay -> settle changes /api/balance, leaves summary income/expense unchanged", async () => {
    const app = makeApp();
    const salary = await createCategory(app, "Lương", "income");
    const food = await createCategory(app, "Ăn uống", "expense");

    await app.request(
      "/api/checkpoints",
      send("POST", { at: "2026-11-01T00:00:00+07:00", amount: 10_000_000 }),
    );
    await app.request(
      "/api/transactions",
      send("POST", {
        occurredAt: "2026-11-05T08:00:00+07:00",
        categoryId: salary.id,
        amount: 5_000_000,
        note: null,
      }),
    );
    await createTx(app, food.id, 200_000);

    const endNov = encodeURIComponent("2026-11-30T23:59:59+07:00");
    expect(
      (
        (await (await app.request(`/api/balance?at=${endNov}`)).json()) as {
          balance: number;
        }
      ).balance,
    ).toBe(14_800_000);

    // 1. Create lend loan of 3,000,000
    const createdRes = await app.request(
      "/api/loans",
      send("POST", {
        direction: "lend",
        person: "Anh B",
        amount: 3_000_000,
        occurredAt: "2026-11-10T10:00:00+07:00",
        dueDate: "2026-11-25",
        note: "Tiền nhà",
      }),
    );
    expect(createdRes.status).toBe(201);
    const loan = (await createdRes.json()) as {
      id: string;
      outstanding: number;
      entries: { id: string }[];
    };
    expect(loan.outstanding).toBe(3_000_000);

    expect(
      (
        (await (await app.request(`/api/balance?at=${endNov}`)).json()) as {
          balance: number;
        }
      ).balance,
    ).toBe(11_800_000);
    expect(
      await (await app.request("/api/summary?month=2026-11")).json(),
    ).toMatchObject({
      income: 5_000_000,
      expense: 200_000,
      loanNet: -3_000_000,
      investNet: 0,
      closing: 11_800_000,
    });

    // 2. Partial repayment of 1,200,000
    const repayRes = await app.request(
      `/api/loans/${loan.id}/entries`,
      send("POST", {
        kind: "repayment",
        amount: 1_200_000,
        occurredAt: "2026-11-12T10:00:00+07:00",
        note: "Trả đợt 1",
      }),
    );
    expect(repayRes.status).toBe(201);
    expect(
      ((await repayRes.json()) as { outstanding: number }).outstanding,
    ).toBe(1_800_000);
    expect(
      (
        (await (await app.request(`/api/balance?at=${endNov}`)).json()) as {
          balance: number;
        }
      ).balance,
    ).toBe(13_000_000);
    expect(
      await (await app.request("/api/summary?month=2026-11")).json(),
    ).toMatchObject({
      income: 5_000_000,
      expense: 200_000,
      loanNet: -1_800_000,
      investNet: 0,
      closing: 13_000_000,
    });

    // 3. Settle remaining 1,800,000 as paid
    const settleRes = await app.request(
      `/api/loans/${loan.id}/settle`,
      send("POST", { mode: "paid", occurredAt: "2026-11-20T10:00:00+07:00" }),
    );
    expect(settleRes.status).toBe(200);
    expect(await settleRes.json()).toMatchObject({
      outstanding: 0,
      status: "settled",
    });
    expect(
      (
        (await (await app.request(`/api/balance?at=${endNov}`)).json()) as {
          balance: number;
        }
      ).balance,
    ).toBe(14_800_000);
    expect(
      await (await app.request("/api/summary?month=2026-11")).json(),
    ).toMatchObject({
      income: 5_000_000,
      expense: 200_000,
      loanNet: 0,
      investNet: 0,
      closing: 14_800_000,
    });
  });

  it("CRUD loan + entries, listLoanEntries, delete, restore", async () => {
    const app = makeApp();
    const created = await app.request(
      "/api/loans",
      send("POST", {
        direction: "borrow",
        person: "Chị C",
        amount: 1_000_000,
        occurredAt: "2026-11-05T09:00:00+07:00",
        dueDate: null,
        note: null,
      }),
    );
    expect(created.status).toBe(201);
    const loan = (await created.json()) as {
      id: string;
      entries: { id: string }[];
    };
    const principalId = loan.entries[0]?.id ?? "";

    const list = await app.request("/api/loans");
    expect(list.status).toBe(200);
    expect(((await list.json()) as unknown[]).length).toBe(1);

    const detail = await app.request(`/api/loans/${loan.id}`);
    expect(detail.status).toBe(200);
    expect(((await detail.json()) as { person: string }).person).toBe("Chị C");

    const patchedLoan = await app.request(
      `/api/loans/${loan.id}`,
      send("PATCH", { person: "Chị C mới", dueDate: "2026-12-01" }),
    );
    expect(patchedLoan.status).toBe(200);
    expect(((await patchedLoan.json()) as { person: string }).person).toBe(
      "Chị C mới",
    );

    const repayRes = await app.request(
      `/api/loans/${loan.id}/entries`,
      send("POST", {
        kind: "repayment",
        amount: 400_000,
        occurredAt: "2026-11-10T09:00:00+07:00",
        note: "Gửi trước",
      }),
    );
    const repayId = ((await repayRes.json()) as { entries: { id: string }[] })
      .entries[0]?.id;

    const patchedEntry = await app.request(
      `/api/loan-entries/${repayId}`,
      send("PATCH", { amount: 500_000 }),
    );
    expect(patchedEntry.status).toBe(200);
    expect(
      ((await patchedEntry.json()) as { outstanding: number }).outstanding,
    ).toBe(500_000);

    const entriesList = await app.request("/api/loan-entries?month=2026-11");
    expect(entriesList.status).toBe(200);
    expect(((await entriesList.json()) as unknown[]).length).toBe(2);

    const delEntry = await app.request(`/api/loan-entries/${repayId}`, {
      method: "DELETE",
    });
    expect(delEntry.status).toBe(200);
    expect(
      ((await delEntry.json()) as { outstanding: number; entries: unknown[] })
        .outstanding,
    ).toBe(1_000_000);

    // Delete & restore loan
    const delLoan = await app.request(`/api/loans/${loan.id}`, {
      method: "DELETE",
    });
    expect(delLoan.status).toBe(204);
    expect(await (await app.request("/api/loans")).json()).toEqual([]);

    const restoreLoan = await app.request(`/api/loans/${loan.id}/restore`, {
      method: "POST",
    });
    expect(restoreLoan.status).toBe(200);
    expect(
      ((await restoreLoan.json()) as { entries: { id: string }[] }).entries.map(
        (e) => e.id,
      ),
    ).toEqual([principalId]);
  });

  it("converts an expense with note 'Chị A mượn' to a loan and undoes the conversion", async () => {
    const app = makeApp();
    const cat = await createCategory(app, "Khác", "expense");
    const txRes = await app.request(
      "/api/transactions",
      send("POST", {
        occurredAt: "2026-11-15T12:00:00+07:00",
        categoryId: cat.id,
        amount: 500_000,
        note: "Chị A mượn",
      }),
    );
    expect(txRes.status).toBe(201);
    const tx = (await txRes.json()) as { id: string };

    const candidatesRes = await app.request("/api/loan-candidates");
    expect(candidatesRes.status).toBe(200);
    const candidates = (await candidatesRes.json()) as {
      transaction: { id: string };
      person: string | null;
      dueDate: string | null;
    }[];
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.transaction.id).toBe(tx.id);
    expect(candidates[0]?.person).toBe("Chị A");

    const convRes = await app.request(
      "/api/loan-conversions",
      send("POST", {
        items: [{ transactionId: tx.id, person: "Chị A", dueDate: null }],
      }),
    );
    expect(convRes.status).toBe(200);
    const conv = (await convRes.json()) as {
      transactionIds: string[];
      entryIds: string[];
      createdLoanIds: string[];
    };
    expect(conv.transactionIds).toEqual([tx.id]);
    expect(conv.createdLoanIds).toHaveLength(1);

    expect(
      await (await app.request("/api/transactions?month=2026-11")).json(),
    ).toEqual([]);
    expect(await (await app.request("/api/loan-candidates")).json()).toEqual(
      [],
    );
    expect(await (await app.request("/api/loans")).json()).toMatchObject([
      { person: "Chị A", outstanding: 500_000 },
    ]);

    const undoRes = await app.request(
      "/api/loan-conversions/undo",
      send("POST", conv),
    );
    expect(undoRes.status).toBe(204);
    expect(
      (
        (await (
          await app.request("/api/transactions?month=2026-11")
        ).json()) as { id: string }[]
      ).map((t) => t.id),
    ).toEqual([tx.id]);
    expect(
      ((await (await app.request("/api/loan-candidates")).json()) as unknown[])
        .length,
    ).toBe(1);
    expect(await (await app.request("/api/loans")).json()).toEqual([]);
  });

  it("returns 400 VALIDATION and 404 NOT_FOUND across loan routes", async () => {
    const app = makeApp();
    const created = await app.request(
      "/api/loans",
      send("POST", {
        direction: "lend",
        person: "An",
        amount: 100_000,
        occurredAt: "2026-11-05T09:00:00+07:00",
        dueDate: null,
        note: null,
      }),
    );
    const loan = (await created.json()) as {
      id: string;
      entries: { id: string }[];
    };
    const principalId = loan.entries[0]?.id ?? "";
    const repayRes = await app.request(
      `/api/loans/${loan.id}/entries`,
      send("POST", {
        kind: "repayment",
        amount: 50_000,
        occurredAt: "2026-11-06T09:00:00+07:00",
        note: null,
      }),
    );
    const repayId = ((await repayRes.json()) as { entries: { id: string }[] })
      .entries[0]?.id;

    // 400 VALIDATION
    for (const [method, path, body] of [
      ["POST", "/api/loans", { direction: "lend", person: "", amount: 0 }],
      ["PATCH", `/api/loans/${loan.id}`, { person: "" }],
      [
        "POST",
        `/api/loans/${loan.id}/entries`,
        {
          kind: "repayment",
          amount: 200_000,
          occurredAt: "2026-11-07T09:00:00+07:00",
        },
      ],
      [
        "POST",
        `/api/loans/${loan.id}/settle`,
        { mode: "nope", occurredAt: "2026-11-07T09:00:00+07:00" },
      ],
      ["PATCH", `/api/loan-entries/${repayId}`, { amount: 200_000 }],
      ["DELETE", `/api/loan-entries/${principalId}`, undefined],
      ["GET", "/api/loan-entries?month=2026-13", undefined],
      ["GET", "/api/loan-entries", undefined],
      ["POST", "/api/loan-conversions", { items: [] }],
      ["POST", "/api/loan-conversions/undo", { transactionIds: "bad" }],
    ] as const) {
      const res = await app.request(
        path,
        body === undefined ? { method } : send(method, body),
      );
      expect(res.status, `${method} ${path}`).toBe(400);
      expect(((await res.json()) as ErrorBody).error.code).toBe("VALIDATION");
    }

    // 404 NOT_FOUND
    for (const [method, path, body] of [
      ["GET", `/api/loans/${UNKNOWN_ID}`, undefined],
      ["PATCH", `/api/loans/${UNKNOWN_ID}`, { person: "B" }],
      ["DELETE", `/api/loans/${UNKNOWN_ID}`, undefined],
      ["POST", `/api/loans/${UNKNOWN_ID}/restore`, undefined],
      [
        "POST",
        `/api/loans/${UNKNOWN_ID}/entries`,
        {
          kind: "principal",
          amount: 10_000,
          occurredAt: "2026-11-07T09:00:00+07:00",
        },
      ],
      [
        "POST",
        `/api/loans/${UNKNOWN_ID}/settle`,
        { mode: "paid", occurredAt: "2026-11-07T09:00:00+07:00" },
      ],
      ["PATCH", `/api/loan-entries/${UNKNOWN_ID}`, { amount: 10_000 }],
      ["DELETE", `/api/loan-entries/${UNKNOWN_ID}`, undefined],
      [
        "POST",
        "/api/loan-conversions",
        { items: [{ transactionId: UNKNOWN_ID, person: "A" }] },
      ],
    ] as const) {
      const res = await app.request(
        path,
        body === undefined ? { method } : send(method, body),
      );
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(((await res.json()) as ErrorBody).error.code).toBe("NOT_FOUND");
    }
  });
});

describe("GET /api/search", () => {
  function makeSearchApp(impl?: LocalDataService["searchTransactions"]) {
    const service = new LocalDataService(database.db, { origin: "web" });
    const empty: SearchResult = {
      items: [],
      total: 0,
      totals: { income: 0, expense: 0 },
      hasMore: false,
    };
    const spy = vi
      .spyOn(service, "searchTransactions")
      .mockImplementation(impl ?? (async () => empty));
    const app = createApp({
      service,
      version: "1.2.3",
      pingDb: database.ping,
      clientDist: dist,
    });
    return { app, spy };
  }

  it("parses optional params, drops empty strings and empty cat entries", async () => {
    const { app, spy } = makeSearchApp();

    const emptyRes = await app.request("/api/search");
    expect(emptyRes.status).toBe(200);
    expect(spy).toHaveBeenLastCalledWith({});

    const blanksRes = await app.request(
      "/api/search?text=&type=&cat=,,&from=&to=&min=&max=&limit=&offset=",
    );
    expect(blanksRes.status).toBe(200);
    expect(spy).toHaveBeenLastCalledWith({});

    const fullRes = await app.request(
      "/api/search?text=ph%E1%BB%9F&type=expense&cat=id1,,id2,&from=2026-11-01&to=2026-11-30&min=0&max=500000&limit=50&offset=100",
    );
    expect(fullRes.status).toBe(200);
    expect(spy).toHaveBeenLastCalledWith({
      text: "phở",
      type: "expense",
      categoryIds: ["id1", "id2"],
      from: "2026-11-01",
      to: "2026-11-30",
      minAmount: 0,
      maxAmount: 500000,
      limit: 50,
      offset: 100,
    });
  });

  it("returns 400 VALIDATION for non-integer numeric params without calling service", async () => {
    const { app, spy } = makeSearchApp();
    for (const query of [
      "min=abc",
      "max=1.5",
      "limit=-1",
      "offset=1e2",
      "min=99999999999999999999",
    ]) {
      const res = await app.request(`/api/search?${query}`);
      expect(res.status, query).toBe(400);
      const body = (await res.json()) as ErrorBody;
      expect(body.error.code).toBe("VALIDATION");
      expect(body.error.message).toBe(VALIDATION_VI);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it("forwards service VALIDATION errors as 400", async () => {
    const { app } = makeSearchApp(async () => {
      throw new JarsError("VALIDATION", "Invalid date", {
        details: { field: "from" },
      });
    });
    expect((await app.request("/api/search?from=2026-02-30")).status).toBe(400);
    const body = (await (
      await app.request("/api/search?from=2026-02-30")
    ).json()) as ErrorBody;
    expect(body.error.code).toBe("VALIDATION");
    expect(body.error.message).toBe(VALIDATION_VI);
  });
});

describe("jars (PRD-04 v2)", () => {
  const UNKNOWN_ID = "00000000-0000-4000-8000-000000000999";

  it("end-to-end across all 17 jar routes and onWrite hook", async () => {
    const onWrite = vi.fn();
    const app = makeApp({ onWrite });
    const luong = await createCategory(app, "Lương", "income");
    const an = await createCategory(app, "Ăn uống", "expense");
    const cafe = await createCategory(app, "Cafe", "expense");

    await app.request(
      "/api/checkpoints",
      send("POST", { at: "2026-11-01T00:00:00+07:00", amount: 20_000_000 }),
    );

    const tyRes = await app.request(
      "/api/jars",
      send("POST", {
        name: "Thiết yếu",
        kind: "spend",
        startDate: "2026-11-01",
      }),
    );
    expect(tyRes.status).toBe(201);
    const ty = (await tyRes.json()) as { id: string };

    const htRes = await app.request(
      "/api/jars",
      send("POST", {
        name: "Hưởng thụ",
        kind: "spend",
        startDate: "2026-11-01",
      }),
    );
    expect(htRes.status).toBe(201);
    const ht = (await htRes.json()) as { id: string };

    const ttRes = await app.request(
      "/api/jars",
      send("POST", {
        name: "Tăng trưởng",
        kind: "saving",
        startDate: "2026-11-01",
      }),
    );
    expect(ttRes.status).toBe(201);
    const tt = (await ttRes.json()) as { id: string };

    // Assign categories & seed
    expect(
      (
        await app.request(
          `/api/categories/${an.id}/jar`,
          send("PUT", { jarId: ty.id }),
        )
      ).status,
    ).toBe(204);
    expect(
      (
        await app.request(
          `/api/categories/${cafe.id}/jar`,
          send("PUT", { jarId: ht.id }),
        )
      ).status,
    ).toBe(204);

    const seedRes = await app.request(
      "/api/jars/seed",
      send("POST", {
        lines: [
          { jarId: ty.id, amount: 5_000_000 },
          { jarId: tt.id, amount: 10_000_000 },
        ],
      }),
    );
    expect(seedRes.status).toBe(201);

    // Income rule + income tx + preview + apply
    const ruleRes = await app.request(
      "/api/income-rules",
      send("PUT", {
        name: "Lương",
        categoryIds: [luong.id],
        lines: [
          { jarId: ty.id, kind: "fixed", value: 4_500_000 },
          { jarId: ht.id, kind: "fixed", value: 1_500_000 },
          { jarId: tt.id, kind: "remainder" },
        ],
      }),
    );
    expect(ruleRes.status).toBe(200);
    const rule = (await ruleRes.json()) as { id: string };
    expect(
      ((await (await app.request("/api/income-rules")).json()) as unknown[])
        .length,
    ).toBe(1);

    const incRes = await app.request(
      "/api/transactions",
      send("POST", {
        occurredAt: "2026-11-05T09:00:00+07:00",
        categoryId: luong.id,
        amount: 10_000_000,
        note: null,
      }),
    );
    const inc = (await incRes.json()) as { id: string };

    const unallocRes = await app.request("/api/jars/unallocated-income");
    expect(unallocRes.status).toBe(200);
    expect((await unallocRes.json()) as unknown[]).toHaveLength(1);

    const writesBeforePreview = onWrite.mock.calls.length;
    const prevRes = await app.request(
      "/api/jars/preview-allocation",
      send("POST", { txId: inc.id }),
    );
    expect(prevRes.status).toBe(200);
    // preview-allocation là read, không kích hoạt onWrite
    expect(onWrite.mock.calls.length).toBe(writesBeforePreview);
    const prev = (await prevRes.json()) as {
      lines: { jarId: string; amount: number }[];
    };

    const applyRes = await app.request(
      `/api/jars/allocations/${inc.id}`,
      send("POST", { lines: prev.lines }),
    );
    expect(applyRes.status).toBe(200);
    expect(onWrite.mock.calls.length).toBe(writesBeforePreview + 1);

    // Expense override + transfer + reorder
    const cafeTx = await createTx(app, cafe.id, 100_000);
    expect(
      (
        await app.request(
          `/api/transactions/${cafeTx.id}/jar`,
          send("PUT", { jarId: ty.id }),
        )
      ).status,
    ).toBe(204);

    const trRes = await app.request(
      "/api/jars/transfer",
      send("POST", {
        fromJarId: tt.id,
        toJarId: ht.id,
        amount: 500_000,
        note: "Bù",
      }),
    );
    expect(trRes.status).toBe(201);

    expect(
      (
        await app.request(
          "/api/jars/order",
          send("PUT", { ids: [tt.id, ht.id, ty.id] }),
        )
      ).status,
    ).toBe(204);

    const ovRes = await app.request("/api/jars?month=2026-11");
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as {
      balance: number;
      unallocated: number;
      jars: { id: string; balance: number }[];
    };
    expect(ov.jars.map((j) => j.id)).toEqual([tt.id, ht.id, ty.id]);
    expect(ov.balance).toBe(29_900_000);

    const detailRes = await app.request(`/api/jars/${ty.id}?month=2026-11`);
    expect(detailRes.status).toBe(200);
    expect(await detailRes.json()).toMatchObject({
      id: ty.id,
      balance: 9_400_000,
      categoryIds: [an.id],
    });

    // Patch, delete, restore jar, delete income rule
    expect(
      (
        await app.request(
          `/api/jars/${ht.id}`,
          send("PATCH", { name: "Hưởng thụ mới" }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await app.request(
          `/api/jars/${ht.id}`,
          send("DELETE", { balanceTo: tt.id, categoriesTo: ty.id }),
        )
      ).status,
    ).toBe(204);
    expect(
      (await app.request(`/api/jars/${ht.id}/restore`, { method: "POST" }))
        .status,
    ).toBe(200);
    expect(
      (await app.request(`/api/income-rules/${rule.id}`, { method: "DELETE" }))
        .status,
    ).toBe(204);
  });

  it("returns 400 VALIDATION and 404 NOT_FOUND across jar routes", async () => {
    const app = makeApp();
    for (const [method, path, body] of [
      ["GET", "/api/jars?month=2026-13", undefined],
      [
        "POST",
        "/api/jars",
        { name: "", kind: "spend", startDate: "2026-11-01" },
      ],
      ["PUT", "/api/jars/order", { ids: ["bad"] }],
      [
        "POST",
        "/api/jars/transfer",
        { fromJarId: UNKNOWN_ID, toJarId: UNKNOWN_ID, amount: 1 },
      ],
      ["POST", "/api/jars/seed", { lines: [] }],
      [
        "POST",
        "/api/jars/preview-allocation",
        { txId: UNKNOWN_ID, amount: 100 },
      ],
      ["PUT", `/api/categories/${UNKNOWN_ID}/jar`, { jarId: "bad" }],
      ["PUT", `/api/transactions/${UNKNOWN_ID}/jar`, {}],
      ["PUT", "/api/income-rules", { name: "", lines: [] }],
    ] as const) {
      const res = await app.request(
        path,
        body === undefined ? { method } : send(method, body),
      );
      expect(res.status, `${method} ${path}`).toBe(400);
      expect(((await res.json()) as ErrorBody).error.code).toBe("VALIDATION");
    }

    for (const [method, path, body] of [
      ["GET", `/api/jars/${UNKNOWN_ID}`, undefined],
      ["PATCH", `/api/jars/${UNKNOWN_ID}`, { name: "x" }],
      ["DELETE", `/api/jars/${UNKNOWN_ID}`, undefined],
      ["POST", `/api/jars/${UNKNOWN_ID}/restore`, undefined],
      ["DELETE", `/api/income-rules/${UNKNOWN_ID}`, undefined],
      [
        "POST",
        `/api/jars/allocations/${UNKNOWN_ID}`,
        { lines: [{ jarId: UNKNOWN_ID, amount: 100 }] },
      ],
    ] as const) {
      const res = await app.request(
        path,
        body === undefined ? { method } : send(method, body),
      );
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(((await res.json()) as ErrorBody).error.code).toBe("NOT_FOUND");
    }
  });

  it("chuyển lỗi Zod từ allocateIncome thành 400 VALIDATION (không trả 500)", async () => {
    const app = makeApp();
    const luong = await createCategory(app, "Lương", "income");
    const htRes = await app.request(
      "/api/jars",
      send("POST", {
        name: "Hưởng thụ",
        kind: "spend",
        startDate: "2026-11-01",
      }),
    );
    const ht = (await htRes.json()) as { id: string };
    await app.request(
      "/api/income-rules",
      send("PUT", {
        name: "Lương",
        categoryIds: [luong.id],
        lines: [{ jarId: ht.id, kind: "remainder" }],
      }),
    );

    // Giả lập dữ liệu sync có 2 mục tiêu active cùng hũ mẹ với Σ feed_bps = 12000 > 10000
    const ts = "2026-11-18T00:00:00.000Z";
    database.db
      .insert(jars)
      .values([
        {
          id: "00000000-0000-4000-8000-000000000801",
          name: "G1",
          icon: null,
          color: null,
          kind: "goal",
          parentId: ht.id,
          startDate: "2026-11-01",
          target: 1_000_000,
          deadline: "2027-01-01",
          feedBps: 7000,
          status: "active",
          sortOrder: 10,
          updatedAt: ts,
          deletedAt: null,
          origin: "android",
        },
        {
          id: "00000000-0000-4000-8000-000000000802",
          name: "G2",
          icon: null,
          color: null,
          kind: "goal",
          parentId: ht.id,
          startDate: "2026-11-01",
          target: 1_000_000,
          deadline: "2027-01-01",
          feedBps: 5000,
          status: "active",
          sortOrder: 11,
          updatedAt: ts,
          deletedAt: null,
          origin: "android",
        },
      ])
      .run();

    const res = await app.request(
      "/api/jars/preview-allocation",
      send("POST", { amount: 1_000_000, categoryId: luong.id }),
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as ErrorBody).error.code).toBe("VALIDATION");
  });
});
