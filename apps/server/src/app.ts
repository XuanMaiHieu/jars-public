import {
  isJarsError,
  JarsError,
  jarAssignSchema,
  type LocalDataService,
  type SearchQuery,
  type Transaction,
  uuidSchema,
} from "@jars/core";
import { type Context, Hono } from "hono";
import { cors } from "hono/cors";
import type { PriceResult } from "./prices/fetcher";
import { jarPlanRoutes } from "./routes-jar-plans";
import { staticSite } from "./static";

export interface AppDeps {
  service: LocalDataService;
  version: string;
  /** Throws when the database is unusable. */
  pingDb: () => void;
  /** Absolute path of the Expo web export. */
  clientDist: string;
  /** Origins allowed cross-origin on /api (dev only; empty = same-origin only). */
  corsOrigins?: readonly string[];
  /** Called after each successful write (POST/PUT/PATCH/DELETE on data routes). */
  onWrite?: (path: string) => void;
  /** Called after a new transaction is created via POST /api/transactions. */
  onTransactionCreated?: (tx: Transaction) => void;
  /** Optional handler for POST /api/discord/test (not part of Hono RPC AppType). */
  onDiscordTest?: () => Promise<{ ok: boolean; channelId: string | null }>;
  prices?: {
    status(): Promise<{ quotes: PriceResult[]; throttled?: true }>;
    refresh(): Promise<{ quotes: PriceResult[]; throttled?: true }>;
  };
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const WRITE_PATH =
  /^\/api\/(transactions|categories|checkpoints|budgets|loans|loan-entries|loan-conversions|jars|jar-bills|jar-bill-marks|income-rules|investments|investment-entries)(\/|$)/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseUuidArray(v: unknown, field: string): string[] {
  if (!Array.isArray(v)) {
    throw new JarsError("VALIDATION", `Invalid ${field}`, {
      details: { field },
    });
  }
  for (const item of v) {
    const r = uuidSchema.safeParse(item);
    if (!r.success) {
      throw new JarsError("VALIDATION", r.error.message, {
        details: r.error.issues,
      });
    }
  }
  return v as string[];
}

/** Bodies go to core as `unknown`; core validates with zod. */
async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new JarsError("VALIDATION", "Request body is not valid JSON", {
      details: { reason: "invalid_json" },
    });
  }
}

async function readOptionalJson(c: Context): Promise<unknown> {
  const text = await c.req.text();
  if (text.trim() === "") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new JarsError("VALIDATION", "Request body is not valid JSON", {
      details: { reason: "invalid_json" },
    });
  }
}

function parseJarAssign(raw: unknown): { jarId: string | null } {
  const r = jarAssignSchema.safeParse(raw);
  if (!r.success) {
    throw new JarsError("VALIDATION", r.error.message, {
      details: r.error.issues,
    });
  }
  return r.data;
}

function flag(v: string | undefined): boolean {
  return v === "true" || v === "1";
}

function nonEmpty(v: string | undefined): string | undefined {
  return v === undefined || v === "" ? undefined : v;
}

function parseOptInt(
  raw: string | undefined,
  field: string,
): number | undefined {
  const v = nonEmpty(raw);
  if (v === undefined) return undefined;
  if (!/^\d+$/.test(v)) {
    throw new JarsError("VALIDATION", `Invalid ${field}`, {
      details: { field, value: v },
    });
  }
  const n = Number(v);
  if (!Number.isSafeInteger(n)) {
    throw new JarsError("VALIDATION", `Invalid ${field}`, {
      details: { field, value: v },
    });
  }
  return n;
}

/**
 * Builds the Hono app. Pure: no env, no DB opening, no listening (see `main.ts`).
 * Routes are chained so `AppType` carries the full RPC shape (F-09).
 */
export function createApp(deps: AppDeps) {
  const { service } = deps;

  // Core validates inputs (zod) at runtime; the `as never` only bridges the
  // `unknown` request body to the typed service signature.
  const api = new Hono()
    .get("/health", (c) => {
      try {
        deps.pingDb();
        return c.json({
          ok: true as const,
          version: deps.version,
          db: "ok" as const,
        });
      } catch {
        return c.json(
          { ok: false as const, version: deps.version, db: "error" as const },
          503,
        );
      }
    })
    .get("/investment-prices", async (c) =>
      deps.prices
        ? c.json(await deps.prices.status())
        : c.json({ error: "Chưa bật lấy giá" }, 503),
    )
    .post("/investment-prices/refresh", async (c) =>
      deps.prices
        ? c.json(await deps.prices.refresh())
        : c.json({ error: "Chưa bật lấy giá" }, 503),
    )
    // transactions
    .get("/transactions", async (c) =>
      c.json(
        await service.listTransactions({ month: c.req.query("month") ?? "" }),
      ),
    )
    .get("/summary", async (c) =>
      c.json(await service.getMonthSummary(c.req.query("month") ?? "")),
    )
    .post("/transactions", async (c) => {
      const tx = await service.createTransaction((await readJson(c)) as never);
      try {
        deps.onTransactionCreated?.(tx);
      } catch {
        // never fail the user's request if notification fails
      }
      return c.json(tx, 201);
    })
    .patch("/transactions/:id", async (c) =>
      c.json(
        await service.updateTransaction(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/transactions/:id", async (c) => {
      await service.deleteTransaction(c.req.param("id"));
      return c.body(null, 204);
    })
    .post("/transactions/:id/restore", async (c) =>
      c.json(await service.restoreTransaction(c.req.param("id"))),
    )
    // categories
    .get("/categories/usage", async (c) =>
      c.json(await service.getCategoryUsage()),
    )
    .get("/categories", async (c) =>
      c.json(
        await service.listCategories({
          includeDeleted: flag(c.req.query("includeDeleted")),
        }),
      ),
    )
    .post("/categories", async (c) =>
      c.json(await service.createCategory((await readJson(c)) as never), 201),
    )
    .patch("/categories/:id", async (c) =>
      c.json(
        await service.updateCategory(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/categories/:id", async (c) => {
      await service.deleteCategory(c.req.param("id"));
      return c.body(null, 204);
    })
    // stats
    .get("/stats", async (c) =>
      c.json(
        await service.getStats({
          period: (c.req.query("period") ?? "") as never,
          anchor: c.req.query("anchor") ?? "",
        }),
      ),
    )
    // search
    .get("/search", async (c) => {
      const q: SearchQuery = {};
      const text = nonEmpty(c.req.query("text"));
      if (text !== undefined) q.text = text;
      const type = nonEmpty(c.req.query("type"));
      if (type !== undefined) q.type = type as never;
      const cat = nonEmpty(c.req.query("cat"));
      if (cat !== undefined) {
        const categoryIds = cat.split(",").filter((s) => s.length > 0);
        if (categoryIds.length > 0) q.categoryIds = categoryIds;
      }
      const from = nonEmpty(c.req.query("from"));
      if (from !== undefined) q.from = from;
      const to = nonEmpty(c.req.query("to"));
      if (to !== undefined) q.to = to;
      const minAmount = parseOptInt(c.req.query("min"), "min");
      if (minAmount !== undefined) q.minAmount = minAmount;
      const maxAmount = parseOptInt(c.req.query("max"), "max");
      if (maxAmount !== undefined) q.maxAmount = maxAmount;
      const limit = parseOptInt(c.req.query("limit"), "limit");
      if (limit !== undefined) q.limit = limit;
      const offset = parseOptInt(c.req.query("offset"), "offset");
      if (offset !== undefined) q.offset = offset;
      return c.json(await service.searchTransactions(q));
    })
    // số dư (PRD-02 §2, ADR 17)
    .get("/checkpoints", async (c) => {
      const month = c.req.query("month");
      return c.json(
        await service.listCheckpoints(month === undefined ? {} : { month }),
      );
    })
    .post("/checkpoints", async (c) =>
      c.json(await service.createCheckpoint((await readJson(c)) as never), 201),
    )
    .patch("/checkpoints/:id", async (c) =>
      c.json(
        await service.updateCheckpoint(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/checkpoints/:id", async (c) => {
      await service.deleteCheckpoint(c.req.param("id"));
      return c.body(null, 204);
    })
    .get("/balance", async (c) =>
      c.json(await service.getBalance(c.req.query("at"))),
    )
    // ngân sách (PRD-04, ADR 18)
    .get("/budgets", async (c) => {
      const anchor = c.req.query("anchor");
      return c.json(
        await service.listBudgets(anchor === undefined ? {} : { anchor }),
      );
    })
    // Declare static paths before `/budgets/:id` so they are never captured as `:id`.
    .put("/budgets/order", async (c) => {
      const body = await readJson(c);
      const ids = isPlainObject(body) ? body.ids : undefined;
      await service.reorderBudgets(ids as never);
      return c.body(null, 204);
    })
    .post("/budgets/suggest", async (c) =>
      c.json({
        amount: await service.suggestBudgetAmount((await readJson(c)) as never),
      }),
    )
    .get("/budgets/:id", async (c) => {
      const anchor = c.req.query("anchor");
      return c.json(
        await service.getBudget(
          c.req.param("id"),
          anchor === undefined ? {} : { anchor },
        ),
      );
    })
    .post("/budgets", async (c) =>
      c.json(await service.createBudget((await readJson(c)) as never), 201),
    )
    .patch("/budgets/:id", async (c) =>
      c.json(
        await service.updateBudget(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/budgets/:id", async (c) => {
      await service.deleteBudget(c.req.param("id"));
      return c.body(null, 204);
    })
    .post("/budgets/:id/restore", async (c) =>
      c.json(await service.restoreBudget(c.req.param("id"))),
    )
    .get("/budgets-unbudgeted", async (c) => {
      const anchor = c.req.query("anchor");
      return c.json(
        await service.getUnbudgetedSpend(
          anchor === undefined ? {} : { anchor },
        ),
      );
    })
    // mượn · nợ (PRD-05, ADR 19)
    .get("/loans", async (c) => c.json(await service.listLoans()))
    .get("/loans/:id", async (c) =>
      c.json(await service.getLoan(c.req.param("id"))),
    )
    .post("/loans", async (c) =>
      c.json(await service.createLoan((await readJson(c)) as never), 201),
    )
    .patch("/loans/:id", async (c) =>
      c.json(
        await service.updateLoan(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/loans/:id", async (c) => {
      await service.deleteLoan(c.req.param("id"));
      return c.body(null, 204);
    })
    .post("/loans/:id/restore", async (c) =>
      c.json(await service.restoreLoan(c.req.param("id"))),
    )
    .post("/loans/:id/entries", async (c) =>
      c.json(
        await service.addLoanEntry(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
        201,
      ),
    )
    .post("/loans/:id/settle", async (c) =>
      c.json(
        await service.settleLoan(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .get("/loan-entries", async (c) =>
      c.json(
        await service.listLoanEntries({ month: c.req.query("month") ?? "" }),
      ),
    )
    .patch("/loan-entries/:id", async (c) =>
      c.json(
        await service.updateLoanEntry(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/loan-entries/:id", async (c) =>
      c.json(await service.deleteLoanEntry(c.req.param("id"))),
    )
    .get("/loan-candidates", async (c) =>
      c.json(await service.findLoanLikeTransactions()),
    )
    .post("/loan-conversions", async (c) =>
      c.json(
        await service.convertTransactionsToLoans((await readJson(c)) as never),
      ),
    )
    .post("/loan-conversions/undo", async (c) => {
      const raw = await readJson(c);
      if (!isPlainObject(raw)) {
        throw new JarsError("VALIDATION", "Invalid conversion result");
      }
      await service.undoLoanConversion({
        transactionIds: parseUuidArray(raw.transactionIds, "transactionIds"),
        entryIds: parseUuidArray(raw.entryIds, "entryIds"),
        createdLoanIds: parseUuidArray(raw.createdLoanIds, "createdLoanIds"),
      });
      return c.body(null, 204);
    })
    // hũ (PRD-04 v2, ADR 20)
    .get("/jars", async (c) => {
      const month = c.req.query("month");
      return c.json(
        await service.listJars(month === undefined ? {} : { month }),
      );
    })
    // Declare static paths before `/jars/:id` so they are never captured as `:id`.
    .put("/jars/order", async (c) => {
      const body = await readJson(c);
      const ids = isPlainObject(body) ? body.ids : undefined;
      await service.reorderJars(ids as never);
      return c.body(null, 204);
    })
    .post("/jars/transfer", async (c) =>
      c.json(
        await service.transferBetweenJars((await readJson(c)) as never),
        201,
      ),
    )
    .post("/jars/seed", async (c) => {
      const body = await readJson(c);
      const lines = isPlainObject(body) ? body.lines : undefined;
      return c.json(await service.seedJars(lines as never), 201);
    })
    .post("/jars/preview-allocation", async (c) =>
      c.json(await service.previewAllocation((await readJson(c)) as never)),
    )
    .post("/jars/allocations/:txId", async (c) => {
      const body = await readJson(c);
      const lines = isPlainObject(body) ? body.lines : undefined;
      return c.json(
        await service.applyAllocation(c.req.param("txId"), lines as never),
      );
    })
    .get("/jars/unallocated-income", async (c) =>
      c.json(await service.listUnallocatedIncome()),
    )
    .get("/jars/:id", async (c) => {
      const month = c.req.query("month");
      return c.json(
        await service.getJar(
          c.req.param("id"),
          month === undefined ? {} : { month },
        ),
      );
    })
    .post("/jars", async (c) =>
      c.json(await service.createJar((await readJson(c)) as never), 201),
    )
    .patch("/jars/:id", async (c) =>
      c.json(
        await service.updateJar(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/jars/:id", async (c) => {
      const body = await readOptionalJson(c);
      await service.deleteJar(c.req.param("id"), body as never);
      return c.body(null, 204);
    })
    .post("/jars/:id/restore", async (c) =>
      c.json(await service.restoreJar(c.req.param("id"))),
    )
    .put("/categories/:id/jar", async (c) => {
      const { jarId } = parseJarAssign(await readJson(c));
      await service.setCategoryJar(c.req.param("id"), jarId);
      return c.body(null, 204);
    })
    .put("/transactions/:id/jar", async (c) => {
      const { jarId } = parseJarAssign(await readJson(c));
      await service.setTransactionJar(c.req.param("id"), jarId);
      return c.body(null, 204);
    })
    .get("/income-rules", async (c) => c.json(await service.listIncomeRules()))
    .put("/income-rules", async (c) =>
      c.json(await service.saveIncomeRule((await readJson(c)) as never)),
    )
    .delete("/income-rules/:id", async (c) => {
      await service.deleteIncomeRule(c.req.param("id"));
      return c.body(null, 204);
    })
    // khoản cố định & kỳ mục tiêu (PRD-07, PRD-08, ADR 24–25)
    .route("/", jarPlanRoutes(service))
    // đầu tư (PRD-06, ADR 21)
    .get("/investments", async (c) => c.json(await service.listInvestments()))
    .get("/investments/:id", async (c) =>
      c.json(await service.getInvestment(c.req.param("id"))),
    )
    .post("/investments", async (c) =>
      c.json(await service.createInvestment((await readJson(c)) as never), 201),
    )
    .patch("/investments/:id", async (c) =>
      c.json(
        await service.updateInvestment(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/investments/:id", async (c) => {
      await service.deleteInvestment(c.req.param("id"));
      return c.body(null, 204);
    })
    .post("/investments/:id/restore", async (c) =>
      c.json(await service.restoreInvestment(c.req.param("id"))),
    )
    .post("/investments/:id/entries", async (c) =>
      c.json(
        await service.addInvestmentEntry(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
        201,
      ),
    )
    .get("/investment-entries", async (c) =>
      c.json(
        await service.listInvestmentEntries({
          month: c.req.query("month") ?? "",
        }),
      ),
    )
    .patch("/investment-entries/:id", async (c) =>
      c.json(
        await service.updateInvestmentEntry(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/investment-entries/:id", async (c) =>
      c.json(await service.deleteInvestmentEntry(c.req.param("id"))),
    )
    .post("/investment-entries/:id/restore", async (c) =>
      c.json(await service.restoreInvestmentEntry(c.req.param("id"))),
    )
    .get("/investment-overview", async (c) =>
      c.json(await service.getInvestmentOverview()),
    )
    .get("/investment-series", async (c) =>
      c.json(
        await service.getInvestmentSeries(
          (c.req.query("range") ?? "") as never,
        ),
      ),
    )
    .get("/asset-prices", async (c) => {
      const q: Record<string, string> = {};
      for (const key of ["provider", "product", "from", "to"] as const) {
        const v = nonEmpty(c.req.query(key));
        if (v !== undefined) q[key] = v;
      }
      return c.json(await service.listAssetPrices(q as never));
    })
    // sync
    .get("/sync/status", async (c) => c.json(await service.getSyncStatus()))
    .post("/sync", async (c) => c.json(await service.syncNow()));

  const base = new Hono();
  if (deps.corsOrigins !== undefined && deps.corsOrigins.length > 0) {
    base.use("/api/*", cors({ origin: [...deps.corsOrigins] }));
  }
  if (deps.onWrite) {
    const onWrite = deps.onWrite;
    base.use("/api/*", async (c, next) => {
      await next();
      if (
        WRITE_METHODS.has(c.req.method) &&
        WRITE_PATH.test(c.req.path) &&
        c.req.path !== "/api/budgets/suggest" &&
        c.req.path !== "/api/jars/preview-allocation" &&
        c.res.status < 400
      ) {
        try {
          onWrite(c.req.path);
        } catch {
          // a scheduler problem must never fail the user's request
        }
      }
    });
  }
  if (deps.onDiscordTest) {
    const onDiscordTest = deps.onDiscordTest;
    base.post("/api/discord/test", async (c) => c.json(await onDiscordTest()));
  }
  // `route` returns the same instance typed with the API schema → AppType keeps the RPC shape.
  const app = base.route("/api", api);

  app.onError((err, c) => {
    if (isJarsError(err)) {
      return c.json(
        {
          error: {
            code: err.code,
            message: err.messageVi,
            details: err.details ?? null,
          },
        },
        err.httpStatus as 400,
      );
    }
    console.error(
      "Unhandled error:",
      err instanceof Error ? err.name : "unknown",
    );
    const internal = new JarsError("INTERNAL");
    return c.json(
      {
        error: {
          code: internal.code,
          message: internal.messageVi,
          details: null,
        },
      },
      500,
    );
  });

  // Unknown API paths must be JSON 404s, never the SPA shell.
  app.all("/api/*", (c) => {
    const e = new JarsError("NOT_FOUND");
    return c.json(
      { error: { code: e.code, message: e.messageVi, details: null } },
      404,
    );
  });
  app.all("*", staticSite(deps.clientDist));

  return app;
}

export type AppType = ReturnType<typeof createApp>;
