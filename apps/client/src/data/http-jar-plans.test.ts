import { describe, expect, it, vi } from "vitest";
import { HttpDataService } from "./http-data-service";

const JAR_ID = "7c0f3a52-9a6e-4a77-8d6f-2c6a1d6d5b11";
const BILL_ID = "7c0f3a52-9a6e-4a77-8d6f-2c6a1d6d5b22";
const MARK_ID = "7c0f3a52-9a6e-4a77-8d6f-2c6a1d6d5b33";
const TX_ID = "7c0f3a52-9a6e-4a77-8d6f-2c6a1d6d5b44";

function makeService(handler: (req: Request) => Response | Promise<Response>) {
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

describe("HttpDataService: khoản cố định & kỳ mục tiêu", () => {
  it("gọi đúng URL và method cho CRUD khoản cố định", async () => {
    const seen: string[] = [];
    const { svc } = makeService((req) => {
      const u = new URL(req.url);
      seen.push(`${req.method} ${u.pathname}${u.search}`);
      if (req.method === "DELETE") return new Response(null, { status: 204 });
      if (req.method === "GET") return json([]);
      return json({ id: BILL_ID }, req.method === "POST" ? 201 : 200);
    });

    await svc.listJarBills();
    await svc.listJarBills(JAR_ID);
    await svc.createJarBill({
      jarId: JAR_ID,
      name: "Tiền nhà",
      amount: 3_000_000,
      dueDay: 5,
      startMonth: "2026-12",
    });
    await svc.updateJarBill(BILL_ID, { amount: 3_200_000 });
    await svc.deleteJarBill(BILL_ID);

    expect(seen).toEqual([
      "GET /api/jar-bills",
      `GET /api/jar-bills?jarId=${JAR_ID}`,
      "POST /api/jar-bills",
      `PATCH /api/jar-bills/${BILL_ID}`,
      `DELETE /api/jar-bills/${BILL_ID}`,
    ]);
  });

  it("gọi đúng URL và body cho markBillPaid, skipBill, unmarkBill, billCandidates và suggestBillForTransaction", async () => {
    const seen: { req: string; body: unknown }[] = [];
    const { svc } = makeService(async (req) => {
      const u = new URL(req.url);
      const body =
        req.method === "POST" ? ((await req.json()) as unknown) : null;
      seen.push({ req: `${req.method} ${u.pathname}${u.search}`, body });
      if (req.method === "DELETE") return new Response(null, { status: 204 });
      if (u.pathname.endsWith("/candidates")) return json([]);
      if (u.pathname.endsWith("/bill-suggestion")) return json(null);
      if (u.pathname.endsWith("/bill-mark")) return json(null);
      return json({ id: MARK_ID }, 201);
    });

    await svc.markBillPaid({
      billId: BILL_ID,
      month: "2026-12",
      transactionId: TX_ID,
    });
    await svc.skipBill({ billId: BILL_ID, month: "2026-12" });
    await svc.unmarkBill(MARK_ID);
    await svc.billCandidates(BILL_ID, "2026-12");
    await svc.suggestBillForTransaction(TX_ID);
    await svc.getTransactionBillMark(TX_ID);

    expect(seen).toEqual([
      {
        req: "POST /api/jar-bill-marks/paid",
        body: { billId: BILL_ID, month: "2026-12", transactionId: TX_ID },
      },
      {
        req: "POST /api/jar-bill-marks/skip",
        body: { billId: BILL_ID, month: "2026-12" },
      },
      { req: `DELETE /api/jar-bill-marks/${MARK_ID}`, body: null },
      {
        req: `GET /api/jar-bills/${BILL_ID}/candidates?month=2026-12`,
        body: null,
      },
      { req: `GET /api/transactions/${TX_ID}/bill-suggestion`, body: null },
      { req: `GET /api/transactions/${TX_ID}/bill-mark`, body: null },
    ]);
  });

  it("gọi đúng URL và body cho skipGoalCycle và unskipGoalCycle", async () => {
    const seen: { req: string; body: unknown }[] = [];
    const { svc } = makeService(async (req) => {
      const u = new URL(req.url);
      const body = (await req.json()) as unknown;
      seen.push({ req: `${req.method} ${u.pathname}`, body });
      return u.pathname.endsWith("/unskip")
        ? new Response(null, { status: 204 })
        : json({ id: MARK_ID }, 201);
    });

    await svc.skipGoalCycle({ jarId: JAR_ID, cycleIndex: 0 });
    await svc.unskipGoalCycle({ jarId: JAR_ID, cycleIndex: 0 });

    expect(seen).toEqual([
      { req: `POST /api/jars/${JAR_ID}/cycles/skip`, body: { cycleIndex: 0 } },
      {
        req: `POST /api/jars/${JAR_ID}/cycles/unskip`,
        body: { cycleIndex: 0 },
      },
    ]);
  });
});
