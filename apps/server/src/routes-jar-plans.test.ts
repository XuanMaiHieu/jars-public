import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalDataService } from "@jars/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { type OpenedDatabase, openDatabase } from "./db";

let database: OpenedDatabase;
let dist: string;

function makeApp(onWrite?: (path: string) => void) {
  let tick = 0;
  const service = new LocalDataService(database.db, {
    origin: "web",
    now: () =>
      new Date(Date.parse("2026-12-10T05:00:00.000Z") + tick++).toISOString(),
  });
  return createApp({
    service,
    version: "1.0.0",
    pingDb: database.ping,
    clientDist: dist,
    ...(onWrite ? { onWrite } : {}),
  });
}

async function reqJson(
  app: ReturnType<typeof makeApp>,
  method: string,
  path: string,
  body?: unknown,
) {
  const res = await app.request(path, {
    method,
    ...(body !== undefined
      ? {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const text = await res.text();
  return {
    status: res.status,
    body:
      text.length > 0 ? (JSON.parse(text) as Record<string, unknown>) : null,
  };
}

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), "jars-plans-api-"));
  dist = join(dir, "dist");
  mkdirSync(dist, { recursive: true });
  database = openDatabase(join(dir, "test.db"));
});

afterEach(() => {
  database.close();
  rmSync(join(dist, ".."), { recursive: true, force: true });
});

describe("Routes khoản cố định & kỳ mục tiêu (PRD-07, PRD-08)", () => {
  it("CRUD khoản cố định, đánh dấu paid/skip/unmark, ứng viên, gợi ý và trả 409 CONFLICT khi trùng giao dịch", async () => {
    const onWrite = vi.fn();
    const app = makeApp(onWrite);

    const jarRes = await reqJson(app, "POST", "/api/jars", {
      name: "Thiết yếu",
      kind: "spend",
      startDate: "2026-11-01",
    });
    const jarId = String(jarRes.body?.id);
    const catRes = await reqJson(app, "POST", "/api/categories", {
      name: "Dịch vụ",
      type: "expense",
    });
    const catId = String(catRes.body?.id);
    await reqJson(app, "PUT", `/api/categories/${catId}/jar`, { jarId });

    // Tạo 2 khoản cố định
    const b1Res = await reqJson(app, "POST", "/api/jar-bills", {
      jarId,
      name: "Google One",
      amount: 150_000,
      dueDay: 5,
      categoryId: catId,
      startMonth: "2026-11",
    });
    expect(b1Res.status).toBe(201);
    const b1Id = String(b1Res.body?.id);

    const b2Res = await reqJson(app, "POST", "/api/jar-bills", {
      jarId,
      name: "App chi tiêu",
      amount: 68_000,
      dueDay: 20,
      categoryId: catId,
      startMonth: "2026-12",
    });
    const b2Id = String(b2Res.body?.id);

    // Liệt kê + sửa
    const listRes = await reqJson(app, "GET", `/api/jar-bills?jarId=${jarId}`);
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body) && listRes.body.length).toBe(2);

    const patchRes = await reqJson(app, "PATCH", `/api/jar-bills/${b1Id}`, {
      amount: 160_000,
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body?.amount).toBe(160_000);

    // Tạo giao dịch chi → gợi ý + ứng viên
    const txRes = await reqJson(app, "POST", "/api/transactions", {
      occurredAt: "2026-12-05T09:00:00+07:00",
      categoryId: catId,
      amount: 160_000,
      note: "Google",
    });
    const txId = String(txRes.body?.id);

    const sugRes = await reqJson(
      app,
      "GET",
      `/api/transactions/${txId}/bill-suggestion`,
    );
    expect(sugRes.status).toBe(200);
    expect((sugRes.body?.primary as { id?: string } | undefined)?.id).toBe(
      b1Id,
    );

    const candRes = await reqJson(
      app,
      "GET",
      `/api/jar-bills/${b1Id}/candidates?month=2026-12`,
    );
    expect(candRes.status).toBe(200);
    expect(Array.isArray(candRes.body) && candRes.body.length).toBe(1);

    // Đánh dấu paid → trùng giao dịch ở b2 trả 409 CONFLICT
    const paidRes = await reqJson(app, "POST", "/api/jar-bill-marks/paid", {
      billId: b1Id,
      month: "2026-12",
      transactionId: txId,
    });
    expect(paidRes.status).toBe(201);
    const paidMarkId = String(paidRes.body?.id);

    const lookupRes = await reqJson(
      app,
      "GET",
      `/api/transactions/${txId}/bill-mark`,
    );
    expect(lookupRes.status).toBe(200);
    expect((lookupRes.body as { billId?: string } | null)?.billId).toBe(b1Id);

    const conflictRes = await reqJson(app, "POST", "/api/jar-bill-marks/paid", {
      billId: b2Id,
      month: "2026-12",
      transactionId: txId,
    });
    expect(conflictRes.status).toBe(409);
    expect(
      (conflictRes.body?.error as { code?: string } | undefined)?.code,
    ).toBe("CONFLICT");

    // Bỏ đánh dấu → skip → xoá mềm khoản
    const unmarkRes = await reqJson(
      app,
      "DELETE",
      `/api/jar-bill-marks/${paidMarkId}`,
    );
    expect(unmarkRes.status).toBe(204);

    const skipRes = await reqJson(app, "POST", "/api/jar-bill-marks/skip", {
      billId: b1Id,
      month: "2026-12",
    });
    expect(skipRes.status).toBe(201);

    const delRes = await reqJson(app, "DELETE", `/api/jar-bills/${b2Id}`);
    expect(delRes.status).toBe(204);

    // onWrite được gọi cho các route ghi jar-bills / jar-bill-marks
    const calledPaths = onWrite.mock.calls.map((c) => c[0]);
    expect(calledPaths).toContain("/api/jar-bills");
    expect(calledPaths).toContain("/api/jar-bill-marks/paid");
  });

  it("skipGoalCycle và unskipGoalCycle qua HTTP trả 201/204 và chặn mục tiêu không lặp (400)", async () => {
    const app = makeApp();
    const ttRes = await reqJson(app, "POST", "/api/jars", {
      name: "Tăng trưởng",
      kind: "saving",
      startDate: "2025-09-01",
    });
    const ttId = String(ttRes.body?.id);

    const goalRes = await reqJson(app, "POST", "/api/jars", {
      name: "Bảo hiểm năm",
      kind: "goal",
      parentId: ttId,
      startDate: "2025-09-01",
      target: 12_000_000,
      deadline: "2026-08-31",
      feedBps: 2000,
      renewMonths: 12,
    });
    const goalId = String(goalRes.body?.id);

    const skipRes = await reqJson(
      app,
      "POST",
      `/api/jars/${goalId}/cycles/skip`,
      {
        cycleIndex: 0,
      },
    );
    expect(skipRes.status).toBe(201);

    const unskipRes = await reqJson(
      app,
      "POST",
      `/api/jars/${goalId}/cycles/unskip`,
      { cycleIndex: 0 },
    );
    expect(unskipRes.status).toBe(204);

    const badRes = await reqJson(
      app,
      "POST",
      `/api/jars/${goalId}/cycles/skip`,
      { cycleIndex: 99 },
    );
    expect(badRes.status).toBe(400);
  });
});
