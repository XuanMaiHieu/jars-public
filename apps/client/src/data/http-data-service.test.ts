import { isJarsError, JarsError } from "@jars/core";
import { describe, expect, it, vi } from "vitest";
import { NetworkError, userMessage } from "./errors";
import { HttpDataService } from "./http-data-service";

const ID = "7c0f3a52-9a6e-4a77-8d6f-2c6a1d6d5b11";

function service(handler: (req: Request) => Response | Promise<Response>) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) =>
      handler(new Request(input, init)),
  );
  const svc = new HttpDataService({
    baseUrl: "http://api.test",
    fetch: fetchMock as unknown as typeof fetch,
  });
  return { svc, fetchMock };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("HttpDataService requests", () => {
  it("lists transactions with ?month=", async () => {
    const { svc, fetchMock } = service(() => json([]));
    await expect(svc.listTransactions({ month: "2026-11" })).resolves.toEqual(
      [],
    );
    const req = fetchMock.mock.calls[0];
    expect(String(req?.[0])).toBe(
      "http://api.test/api/transactions?month=2026-11",
    );
  });

  it("posts the input as JSON and returns the created row", async () => {
    const input = {
      occurredAt: "2026-11-14T08:56:00+07:00",
      categoryId: ID,
      amount: 28000,
      note: null,
    };
    let seen: unknown;
    const { svc } = service(async (req) => {
      seen = { method: req.method, body: await req.json() };
      return json({ id: ID, ...input }, 201);
    });
    const created = await svc.createTransaction(input);
    expect(created.id).toBe(ID);
    expect(seen).toEqual({ method: "POST", body: input });
  });

  it("patches by id and deletes with 204", async () => {
    const calls: string[] = [];
    const { svc } = service((req) => {
      calls.push(`${req.method} ${new URL(req.url).pathname}`);
      return req.method === "DELETE"
        ? new Response(null, { status: 204 })
        : json({ id: ID });
    });
    await svc.updateCategory(ID, { name: "Ăn" });
    await expect(svc.deleteCategory(ID)).resolves.toBeUndefined();
    await expect(svc.deleteTransaction(ID)).resolves.toBeUndefined();
    expect(calls).toEqual([
      `PATCH /api/categories/${ID}`,
      `DELETE /api/categories/${ID}`,
      `DELETE /api/transactions/${ID}`,
    ]);
  });

  it("passes includeDeleted for categories", async () => {
    const { svc, fetchMock } = service(() => json([]));
    await svc.listCategories({ includeDeleted: true });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "includeDeleted=true",
    );
  });

  it("checkpoints: list (?month), create, patch, delete; balance (?at)", async () => {
    const calls: string[] = [];
    const bodies: unknown[] = [];
    const { svc } = service(async (req) => {
      const u = new URL(req.url);
      calls.push(`${req.method} ${u.pathname}${u.search}`);
      if (req.method === "POST" || req.method === "PATCH") {
        bodies.push(await req.json());
      }
      if (req.method === "DELETE") return new Response(null, { status: 204 });
      if (u.pathname === "/api/balance") {
        return json({ balance: 5, checkpoint: null });
      }
      return req.method === "GET" ? json([]) : json({ id: ID }, 201);
    });
    await svc.listCheckpoints();
    await svc.listCheckpoints({ month: "2026-11" });
    await svc.createCheckpoint({ at: "2026-11-01T00:00:00+07:00", amount: -1 });
    await svc.updateCheckpoint(ID, { note: "x" });
    await expect(svc.deleteCheckpoint(ID)).resolves.toBeUndefined();
    await expect(svc.getBalance()).resolves.toEqual({
      balance: 5,
      checkpoint: null,
    });
    await svc.getBalance("2026-11-30T00:00:00+07:00");
    expect(calls).toEqual([
      "GET /api/checkpoints",
      "GET /api/checkpoints?month=2026-11",
      "POST /api/checkpoints",
      `PATCH /api/checkpoints/${ID}`,
      `DELETE /api/checkpoints/${ID}`,
      "GET /api/balance",
      `GET /api/balance?at=${encodeURIComponent("2026-11-30T00:00:00+07:00")}`,
    ]);
    expect(bodies).toEqual([
      { at: "2026-11-01T00:00:00+07:00", amount: -1 },
      { note: "x" },
    ]);
  });

  it("restores a transaction via POST /restore and reads category usage", async () => {
    const calls: string[] = [];
    const { svc } = service((req) => {
      const path = new URL(req.url).pathname;
      calls.push(`${req.method} ${path}`);
      return path.endsWith("/usage")
        ? json([{ categoryId: ID, count: 3 }])
        : json({ id: ID, deletedAt: null });
    });
    await expect(svc.restoreTransaction(ID)).resolves.toMatchObject({ id: ID });
    await expect(svc.getCategoryUsage()).resolves.toEqual([
      { categoryId: ID, count: 3 },
    ]);
    expect(calls).toEqual([
      `POST /api/transactions/${ID}/restore`,
      "GET /api/categories/usage",
    ]);
  });
});

describe("HttpDataService error mapping", () => {
  it("maps { error: { code, message, details } } to JarsError", async () => {
    const { svc } = service(() =>
      json(
        {
          error: {
            code: "DUPLICATE_NAME",
            message: "Đã có danh mục cùng tên.",
            details: { name: "Ăn" },
          },
        },
        409,
      ),
    );
    const err = await svc
      .createCategory({ name: "Ăn", type: "expense", icon: null, color: null })
      .catch((e: unknown) => e);
    expect(isJarsError(err)).toBe(true);
    const e = err as JarsError;
    expect(e.code).toBe("DUPLICATE_NAME");
    expect(e.message).toBe("Đã có danh mục cùng tên.");
    expect(e.messageVi).toBe("Đã có danh mục cùng tên.");
    expect(e.details).toEqual({ name: "Ăn" });
    expect(userMessage(e)).toBe("Đã có danh mục cùng tên.");
  });

  it("maps validation errors", async () => {
    const { svc } = service(() =>
      json({ error: { code: "VALIDATION", message: "x", details: null } }, 400),
    );
    await expect(svc.getMonthSummary("bad")).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("falls back to INTERNAL for unknown codes", async () => {
    const { svc } = service(() =>
      json({ error: { code: "WAT", message: "m", details: null } }, 418),
    );
    await expect(svc.listCategories()).rejects.toMatchObject({
      code: "INTERNAL",
      details: { status: 418 },
    });
  });

  it("falls back to INTERNAL for non-JSON error bodies (proxy HTML)", async () => {
    const { svc } = service(
      () => new Response("<html>Bad gateway</html>", { status: 502 }),
    );
    const err = (await svc
      .listCategories()
      .catch((e: unknown) => e)) as JarsError;
    expect(err).toBeInstanceOf(JarsError);
    expect(err.code).toBe("INTERNAL");
    expect(userMessage(err)).toBe("Đã xảy ra lỗi. Vui lòng thử lại.");
  });

  it("wraps fetch failures in a Vietnamese NetworkError", async () => {
    const { svc } = service(() => {
      throw new TypeError("Failed to fetch");
    });
    const err = await svc.listCategories().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NetworkError);
    expect(userMessage(err)).toMatch(/Không kết nối được/);
  });
});

describe("HttpDataService stats", () => {
  it("gets stats with ?period=&anchor=", async () => {
    const { svc, fetchMock } = service(() => json({ buckets: [] }));
    await svc.getStats({ period: "week", anchor: "2026-11-16" });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/api/stats");
    expect(url.searchParams.get("period")).toBe("week");
    expect(url.searchParams.get("anchor")).toBe("2026-11-16");
  });
});

describe("HttpDataService search", () => {
  it("requests /api/search with normalized query params and omits empty fields", async () => {
    const payload = {
      items: [],
      total: 0,
      totals: { income: 0, expense: 0 },
      hasMore: false,
    };
    const { svc, fetchMock } = service(() => json(payload));

    await expect(svc.searchTransactions({})).resolves.toEqual(payload);
    const bareUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(bareUrl.pathname).toBe("/api/search");
    expect(bareUrl.search).toBe("");

    await svc.searchTransactions({
      text: "bún bò",
      type: "expense",
      categoryIds: ["id-2", "id-1"],
      from: "2026-11-01",
      to: "2026-11-30",
      minAmount: 0,
      maxAmount: 100000,
      limit: 50,
      offset: 100,
    });
    const fullUrl = new URL(String(fetchMock.mock.calls[1]?.[0]));
    expect(fullUrl.pathname).toBe("/api/search");
    expect(fullUrl.searchParams.get("text")).toBe("bún bò");
    expect(fullUrl.searchParams.get("type")).toBe("expense");
    expect(fullUrl.searchParams.get("cat")).toBe("id-1,id-2");
    expect(fullUrl.searchParams.get("from")).toBe("2026-11-01");
    expect(fullUrl.searchParams.get("to")).toBe("2026-11-30");
    expect(fullUrl.searchParams.get("min")).toBe("0");
    expect(fullUrl.searchParams.get("max")).toBe("100000");
    expect(fullUrl.searchParams.get("limit")).toBe("50");
    expect(fullUrl.searchParams.get("offset")).toBe("100");
  });

  it("maps 400 VALIDATION from /api/search to JarsError", async () => {
    const { svc } = service(() =>
      json({ error: { code: "VALIDATION", message: "x", details: null } }, 400),
    );
    await expect(
      svc.searchTransactions({ from: "2026-02-30" }),
    ).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });
});

describe("HttpDataService budgets", () => {
  it("calls budget endpoints with right URL, method, body and decodes responses", async () => {
    const calls: string[] = [];
    const bodies: unknown[] = [];
    const { svc } = service(async (req) => {
      const u = new URL(req.url);
      calls.push(`${req.method} ${u.pathname}${u.search}`);
      if (
        req.method === "POST" ||
        req.method === "PUT" ||
        req.method === "PATCH"
      ) {
        const text = await req.text();
        bodies.push(text ? JSON.parse(text) : null);
      }
      if (req.method === "DELETE" || u.pathname === "/api/budgets/order") {
        return new Response(null, { status: 204 });
      }
      if (u.pathname === "/api/budgets/suggest") {
        return json({ amount: 950_000 });
      }
      if (u.pathname === "/api/budgets-unbudgeted") {
        return json({ amount: 120_000, categories: [] });
      }
      if (u.pathname === "/api/budgets" && req.method === "GET") {
        return json([]);
      }
      return json(
        { id: ID },
        req.method === "POST" && u.pathname === "/api/budgets" ? 201 : 200,
      );
    });

    await expect(svc.listBudgets()).resolves.toEqual([]);
    await svc.listBudgets({ anchor: "2026-11-18" });
    await svc.getBudget(ID);
    await svc.getBudget(ID, { anchor: "2026-11-18" });
    await svc.createBudget({
      name: "Ăn uống",
      period: "month",
      scope: "all",
      startDate: "2026-11-01",
      amount: 1_000_000,
    });
    await svc.updateBudget(ID, { name: "Ăn", amount: 1_200_000 });
    await expect(svc.deleteBudget(ID)).resolves.toBeUndefined();
    await svc.restoreBudget(ID);
    await expect(svc.reorderBudgets([ID])).resolves.toBeUndefined();
    await expect(
      svc.suggestBudgetAmount({ scope: "all", period: "month" }),
    ).resolves.toBe(950_000);
    await expect(svc.getUnbudgetedSpend()).resolves.toEqual({
      amount: 120_000,
      categories: [],
    });
    await svc.getUnbudgetedSpend({ anchor: "2026-11-18" });

    expect(calls).toEqual([
      "GET /api/budgets",
      "GET /api/budgets?anchor=2026-11-18",
      `GET /api/budgets/${ID}`,
      `GET /api/budgets/${ID}?anchor=2026-11-18`,
      "POST /api/budgets",
      `PATCH /api/budgets/${ID}`,
      `DELETE /api/budgets/${ID}`,
      `POST /api/budgets/${ID}/restore`,
      "PUT /api/budgets/order",
      "POST /api/budgets/suggest",
      "GET /api/budgets-unbudgeted",
      "GET /api/budgets-unbudgeted?anchor=2026-11-18",
    ]);
    expect(bodies).toEqual([
      {
        name: "Ăn uống",
        period: "month",
        scope: "all",
        startDate: "2026-11-01",
        amount: 1_000_000,
      },
      { name: "Ăn", amount: 1_200_000 },
      null,
      { ids: [ID] },
      { scope: "all", period: "month" },
    ]);
  });

  it("maps budget errors to JarsError", async () => {
    const { svc } = service(() =>
      json(
        { error: { code: "NOT_FOUND", message: "missing", details: null } },
        404,
      ),
    );
    await expect(svc.getBudget(ID)).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "missing",
    });
  });
});

describe("HttpDataService loans", () => {
  it("calls loan endpoints with right URL, method, body and decodes responses", async () => {
    const calls: string[] = [];
    const bodies: unknown[] = [];
    const entryId = "11111111-1111-4111-8111-111111111111";
    const { svc } = service(async (req) => {
      const u = new URL(req.url);
      calls.push(`${req.method} ${u.pathname}${u.search}`);
      if (req.method === "POST" || req.method === "PATCH") {
        const text = await req.text();
        bodies.push(text ? JSON.parse(text) : null);
      }
      if (
        (req.method === "DELETE" && u.pathname === `/api/loans/${ID}`) ||
        u.pathname === "/api/loan-conversions/undo"
      ) {
        return new Response(null, { status: 204 });
      }
      if (u.pathname === "/api/loan-conversions") {
        return json({
          transactionIds: [ID],
          entryIds: [entryId],
          createdLoanIds: [ID],
        });
      }
      if (
        u.pathname === "/api/loans" ||
        u.pathname === "/api/loan-entries" ||
        u.pathname === "/api/loan-candidates"
      ) {
        return req.method === "GET" ? json([]) : json({ id: ID }, 201);
      }
      return json({ id: ID });
    });

    await expect(svc.listLoans()).resolves.toEqual([]);
    await svc.getLoan(ID);
    await svc.createLoan({
      direction: "lend",
      person: "Chị A",
      amount: 500_000,
      occurredAt: "2026-11-15T12:00:00+07:00",
    });
    await svc.updateLoan(ID, { dueDate: "2026-11-30" });
    await expect(svc.deleteLoan(ID)).resolves.toBeUndefined();
    await svc.restoreLoan(ID);
    await svc.addLoanEntry(ID, {
      kind: "repayment",
      amount: 100_000,
      occurredAt: "2026-11-16T12:00:00+07:00",
    });
    await svc.updateLoanEntry(entryId, { amount: 150_000 });
    await expect(svc.deleteLoanEntry(entryId)).resolves.toMatchObject({
      id: ID,
    });
    await svc.settleLoan(ID, {
      mode: "paid",
      occurredAt: "2026-11-20T12:00:00+07:00",
    });
    await expect(svc.listLoanEntries({ month: "2026-11" })).resolves.toEqual(
      [],
    );
    await expect(svc.findLoanLikeTransactions()).resolves.toEqual([]);
    const conv = await svc.convertTransactionsToLoans({
      items: [{ transactionId: ID, person: "Chị A" }],
    });
    await expect(svc.undoLoanConversion(conv)).resolves.toBeUndefined();

    expect(calls).toEqual([
      "GET /api/loans",
      `GET /api/loans/${ID}`,
      "POST /api/loans",
      `PATCH /api/loans/${ID}`,
      `DELETE /api/loans/${ID}`,
      `POST /api/loans/${ID}/restore`,
      `POST /api/loans/${ID}/entries`,
      `PATCH /api/loan-entries/${entryId}`,
      `DELETE /api/loan-entries/${entryId}`,
      `POST /api/loans/${ID}/settle`,
      "GET /api/loan-entries?month=2026-11",
      "GET /api/loan-candidates",
      "POST /api/loan-conversions",
      "POST /api/loan-conversions/undo",
    ]);
    expect(bodies).toEqual([
      {
        direction: "lend",
        person: "Chị A",
        amount: 500_000,
        occurredAt: "2026-11-15T12:00:00+07:00",
      },
      { dueDate: "2026-11-30" },
      null,
      {
        kind: "repayment",
        amount: 100_000,
        occurredAt: "2026-11-16T12:00:00+07:00",
      },
      { amount: 150_000 },
      { mode: "paid", occurredAt: "2026-11-20T12:00:00+07:00" },
      { items: [{ transactionId: ID, person: "Chị A" }] },
      { transactionIds: [ID], entryIds: [entryId], createdLoanIds: [ID] },
    ]);
  });

  it("maps loan validation errors to JarsError", async () => {
    const { svc } = service(() =>
      json(
        {
          error: {
            code: "VALIDATION",
            message: "Còn nợ chỉ 100.000 đ",
            details: null,
          },
        },
        400,
      ),
    );
    await expect(
      svc.addLoanEntry(ID, {
        kind: "repayment",
        amount: 200_000,
        occurredAt: "2026-11-16T12:00:00+07:00",
      }),
    ).rejects.toMatchObject({
      code: "VALIDATION",
      message: "Còn nợ chỉ 100.000 đ",
    });
  });
});

describe("HttpDataService jars", () => {
  it("calls all 17 jar endpoints with right URL, method, body and decodes responses", async () => {
    const calls: string[] = [];
    const bodies: unknown[] = [];
    const jar2 = "11111111-1111-4111-8111-111111111111";
    const { svc } = service(async (req) => {
      const u = new URL(req.url);
      calls.push(`${req.method} ${u.pathname}${u.search}`);
      if (
        req.method === "POST" ||
        req.method === "PUT" ||
        req.method === "PATCH" ||
        req.method === "DELETE"
      ) {
        const text = await req.text();
        if (text) bodies.push(JSON.parse(text));
        else if (req.method !== "DELETE") bodies.push(null);
      }
      if (
        req.method === "DELETE" ||
        u.pathname === "/api/jars/order" ||
        u.pathname === `/api/categories/${ID}/jar` ||
        u.pathname === `/api/transactions/${ID}/jar`
      ) {
        return new Response(null, { status: 204 });
      }
      if (
        u.pathname === "/api/jars/seed" ||
        u.pathname === `/api/jars/allocations/${ID}` ||
        u.pathname === "/api/jars/unallocated-income" ||
        u.pathname === "/api/income-rules"
      ) {
        return json(
          [],
          req.method === "POST" && u.pathname === "/api/jars/seed" ? 201 : 200,
        );
      }
      if (u.pathname === "/api/jars/transfer") {
        return json({ transferGroup: jar2, entries: [] }, 201);
      }
      if (u.pathname === "/api/jars/preview-allocation") {
        return json({ amount: 100, ruleId: null, lines: [], shortfalls: [] });
      }
      if (u.pathname === "/api/jars" && req.method === "GET") {
        return json({
          month: "2026-11",
          balance: 0,
          unallocated: 0,
          jars: [],
          uncategorizedSpend: { amount: 0, count: 0, categories: [] },
          pendingIncome: 0,
        });
      }
      return json(
        { id: ID },
        req.method === "POST" && u.pathname === "/api/jars" ? 201 : 200,
      );
    });

    await svc.listJars();
    await svc.listJars({ month: "2026-11" });
    await svc.getJar(ID);
    await svc.getJar(ID, { month: "2026-11" });
    await svc.createJar({
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    await svc.updateJar(ID, { name: "Thiết yếu mới" });
    await svc.deleteJar(ID);
    await svc.deleteJar(ID, { balanceTo: jar2, categoriesTo: jar2 });
    await svc.restoreJar(ID);
    await svc.reorderJars([ID, jar2]);
    await svc.setCategoryJar(ID, jar2);
    await svc.setTransactionJar(ID, null);
    await svc.listIncomeRules();
    await svc.saveIncomeRule({
      name: "Mặc định",
      categoryIds: [],
      lines: [{ jarId: ID, kind: "remainder" }],
    });
    await svc.deleteIncomeRule(ID);
    await svc.previewAllocation({ txId: ID });
    await svc.applyAllocation(ID, [{ jarId: ID, amount: 100_000 }]);
    await svc.transferBetweenJars({
      fromJarId: ID,
      toJarId: jar2,
      amount: 50_000,
    });
    await svc.seedJars([{ jarId: ID, amount: 500_000 }]);
    await svc.listUnallocatedIncome();

    expect(calls).toEqual([
      "GET /api/jars",
      "GET /api/jars?month=2026-11",
      `GET /api/jars/${ID}`,
      `GET /api/jars/${ID}?month=2026-11`,
      "POST /api/jars",
      `PATCH /api/jars/${ID}`,
      `DELETE /api/jars/${ID}`,
      `DELETE /api/jars/${ID}`,
      `POST /api/jars/${ID}/restore`,
      "PUT /api/jars/order",
      `PUT /api/categories/${ID}/jar`,
      `PUT /api/transactions/${ID}/jar`,
      "GET /api/income-rules",
      "PUT /api/income-rules",
      `DELETE /api/income-rules/${ID}`,
      "POST /api/jars/preview-allocation",
      `POST /api/jars/allocations/${ID}`,
      "POST /api/jars/transfer",
      "POST /api/jars/seed",
      "GET /api/jars/unallocated-income",
    ]);
    expect(bodies).toEqual([
      { name: "Thiết yếu", kind: "spend", startDate: "2026-11-01" },
      { name: "Thiết yếu mới" },
      { balanceTo: jar2, categoriesTo: jar2 },
      null,
      { ids: [ID, jar2] },
      { jarId: jar2 },
      { jarId: null },
      {
        name: "Mặc định",
        categoryIds: [],
        lines: [{ jarId: ID, kind: "remainder" }],
      },
      { txId: ID },
      { lines: [{ jarId: ID, amount: 100_000 }] },
      { fromJarId: ID, toJarId: jar2, amount: 50_000 },
      { lines: [{ jarId: ID, amount: 500_000 }] },
    ]);
  });

  it("maps jar errors to JarsError", async () => {
    const { svc } = service(() =>
      json(
        { error: { code: "VALIDATION", message: "bad jar", details: null } },
        400,
      ),
    );
    await expect(
      svc.createJar({ name: "", kind: "spend", startDate: "2026-11-01" }),
    ).rejects.toMatchObject({ code: "VALIDATION", message: "bad jar" });
  });
});
