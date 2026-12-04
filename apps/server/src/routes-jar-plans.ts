import { JarsError, type LocalDataService } from "@jars/core";
import { type Context, Hono } from "hono";

async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new JarsError("VALIDATION", "Body JSON không hợp lệ");
  }
}

function nonEmpty(v: string | undefined): string | undefined {
  return v !== undefined && v !== "" ? v : undefined;
}

async function readJsonWithJarId(c: Context): Promise<Record<string, unknown>> {
  const body = await readJson(c);
  const jarId = c.req.param("id");
  return typeof body === "object" && body !== null
    ? { ...(body as Record<string, unknown>), jarId }
    : { jarId };
}

/** Routes cho khoản cố định (PRD-07) và kỳ mục tiêu định kỳ (PRD-08). */
export function jarPlanRoutes(service: LocalDataService) {
  return new Hono()
    .route("/", jarBillRoutes(service))
    .route("/", goalCycleRoutes(service));
}

function jarBillRoutes(service: LocalDataService) {
  return new Hono()
    .get("/jar-bills", async (c) =>
      c.json(await service.listJarBills(nonEmpty(c.req.query("jarId")))),
    )
    .post("/jar-bills", async (c) =>
      c.json(await service.createJarBill((await readJson(c)) as never), 201),
    )
    .patch("/jar-bills/:id", async (c) =>
      c.json(
        await service.updateJarBill(
          c.req.param("id"),
          (await readJson(c)) as never,
        ),
      ),
    )
    .delete("/jar-bills/:id", async (c) => {
      await service.deleteJarBill(c.req.param("id"));
      return c.body(null, 204);
    })
    .get("/jar-bills/:id/candidates", async (c) =>
      c.json(
        await service.billCandidates(
          c.req.param("id"),
          c.req.query("month") ?? "",
        ),
      ),
    )
    .post("/jar-bill-marks/paid", async (c) =>
      c.json(await service.markBillPaid((await readJson(c)) as never), 201),
    )
    .post("/jar-bill-marks/skip", async (c) =>
      c.json(await service.skipBill((await readJson(c)) as never), 201),
    )
    .delete("/jar-bill-marks/:id", async (c) => {
      await service.unmarkBill(c.req.param("id"));
      return c.body(null, 204);
    })
    .get("/transactions/:id/bill-suggestion", async (c) =>
      c.json(await service.suggestBillForTransaction(c.req.param("id"))),
    )
    .get("/transactions/:id/bill-mark", async (c) =>
      c.json(await service.getTransactionBillMark(c.req.param("id"))),
    );
}

function goalCycleRoutes(service: LocalDataService) {
  return new Hono()
    .post("/jars/:id/cycles/skip", async (c) =>
      c.json(
        await service.skipGoalCycle((await readJsonWithJarId(c)) as never),
        201,
      ),
    )
    .post("/jars/:id/cycles/unskip", async (c) => {
      await service.unskipGoalCycle((await readJsonWithJarId(c)) as never);
      return c.body(null, 204);
    });
}
