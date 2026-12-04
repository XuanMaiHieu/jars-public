import * as schema from "@jars/db";
import { budgetAmounts, budgets, transactions } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { JarsError, type JarsErrorCode } from "../domain/errors";
import { budgetAmountId } from "../domain/ids";
import type { BudgetInput } from "../domain/schemas";
import { createServices } from "./index";

let db: JarsDb;
let seq: number;
let clock: number;
let svc: ReturnType<typeof createServices>;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  clock = 0;
  svc = createServices(db, {
    origin: "web",
    // Thứ Hai 16/11/2026 12:00 VN (elapsed của tháng 11 = 15,5/30), +1 ms mỗi lần đọc
    now: () => new Date(Date.UTC(2026, 10, 16, 5, 0, 0, clock++)).toISOString(),
    newId: () => uuid(++seq),
  });
});

function expectCode(fn: () => unknown, code: JarsErrorCode) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(JarsError);
    expect((e as JarsError).code).toBe(code);
    return;
  }
  throw new Error(`expected JarsError ${code}, nothing thrown`);
}

const cat = (name: string, type: "expense" | "income" = "expense") =>
  svc.categories.create({ name, type });
const spend = (categoryId: string, iso: string, amount: number) =>
  svc.transactions.create({ occurredAt: iso, categoryId, amount });
const at = (day: string, time = "12:00:00") => `${day}T${time}+07:00`;

function monthly(
  categoryIds: string[],
  amount: number,
  extra: Partial<BudgetInput> = {},
): BudgetInput {
  return {
    name: "Ăn uống",
    period: "month",
    scope: "include",
    categoryIds,
    startDate: "2026-11-01",
    amount,
    ...extra,
  };
}

const viewOf = (id: string, anchor?: string) => {
  const v = svc.budgets
    .list(anchor === undefined ? undefined : { anchor })
    .find((x) => x.id === id);
  if (!v) throw new Error("budget not in list");
  return v;
};

describe("createBudget", () => {
  it("ghi budget + budget_amounts hiệu lực từ ngày đầu kỳ đầu, id uuidv5, sort_order tăng", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(
      monthly([food.id], 950_000, { startDate: "2026-11-17" }),
    );
    expect(b.categoryIds).toEqual([food.id]);
    expect(b.alertPct).toBe(80);
    expect(b.rollover).toBe("none");
    expect(b.sortOrder).toBe(0);
    const rows = db.select().from(budgetAmounts).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: budgetAmountId(b.id, "2026-11-01"), // đầu kỳ chứa 17/11, không phải 17/11
      budgetId: b.id,
      effectiveFrom: "2026-11-01",
      amount: 950_000,
      deletedAt: null,
      origin: "web",
    });
    const b2 = svc.budgets.create(monthly([food.id], 1, { name: "Khác" }));
    expect(b2.sortOrder).toBe(1);
  });

  it("đợt (custom): hạn mức hiệu lực từ start_date", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(
      monthly([food.id], 5_000_000, {
        period: "custom",
        startDate: "2026-12-01",
        endDate: "2026-12-05",
      }),
    );
    expect(db.select().from(budgetAmounts).get()?.effectiveFrom).toBe(
      "2026-12-01",
    );
    expect(b.endDate).toBe("2026-12-05");
  });

  it("từ chối dữ liệu sai bằng VALIDATION", () => {
    const food = cat("Ăn uống");
    expectCode(() => svc.budgets.create(monthly([], 1000)), "VALIDATION");
    expectCode(() => svc.budgets.create(monthly([food.id], 0)), "VALIDATION");
    expectCode(
      () => svc.budgets.create(monthly([food.id], 10.5)),
      "VALIDATION",
    );
    expectCode(
      () => svc.budgets.create(monthly([food.id], 1000, { period: "custom" })),
      "VALIDATION",
    );
    expectCode(
      () =>
        svc.budgets.create(monthly([food.id], 1000, { endDate: "2026-10-01" })),
      "VALIDATION",
    );
    expectCode(() => svc.budgets.create({ name: "" }), "VALIDATION");
    // scope all: danh mục rỗng hợp lệ
    expect(
      svc.budgets.create(monthly([], 1000, { scope: "all" })).categoryIds,
    ).toEqual([]);
  });
});

describe("listBudgets: số liệu và bảng trạng thái (16/11 12:00, T11 elapsed 15,5/30)", () => {
  it("watch: số liệu ví dụ PRD (620.000 / 950.000), làm tròn ghi rõ", () => {
    const food = cat("Ăn uống");
    spend(food.id, at("2026-11-03"), 620_000);
    const b = svc.budgets.create(monthly([food.id], 950_000));
    const v = viewOf(b.id);
    expect(v.current).toMatchObject({
      key: "2026-11",
      firstDay: "2026-11-01",
      lastDay: "2026-11-30",
      start: "2026-11-01T00:00:00+07:00",
      end: "2026-12-01T00:00:00+07:00",
    });
    expect(v.base).toBe(950_000);
    expect(v.carryIn).toBe(0);
    expect(v.available).toBe(950_000);
    expect(v.spent).toBe(620_000);
    expect(v.remaining).toBe(330_000);
    expect(v.pct).toBeCloseTo(65.263, 2);
    // expected = round(950000 × 15,5/30) = 490833,33 → 490833
    expect(v.expected).toBe(490_833);
    expect(v.pace).toBeCloseTo(620_000 / 490_833, 6);
    // daysLeft = 16..30 gồm hôm nay = 15; perDay = floor(330000/15)
    expect(v.daysLeft).toBe(15);
    expect(v.perDay).toBe(22_000);
    // projected = round(620000 / (15,5/30)) = 1.200.000
    expect(v.projected).toBe(1_200_000);
    expect(v.status).toBe("watch");
  });

  it("perDay làm tròn xuống, projected làm tròn nửa lên, mọi số là nguyên", () => {
    const food = cat("Ăn uống");
    spend(food.id, at("2026-11-03"), 1);
    const b = svc.budgets.create(monthly([food.id], 100));
    const v = viewOf(b.id);
    // remaining 99 / 15 ngày = 6,6 → 6
    expect(v.perDay).toBe(6);
    // projected = 1 / (15,5/30) = 1,935 → 2
    expect(v.projected).toBe(2);
    expect(v.expected).toBe(52); // 100 × 0,51666 = 51,67 → 52
    for (const n of [
      v.expected,
      v.perDay,
      v.projected,
      v.remaining,
      v.available,
    ]) {
      expect(Number.isInteger(n)).toBe(true);
    }
  });

  it("ok / warn / over / đúng ngưỡng", () => {
    const food = cat("Ăn uống");
    const mk = (limit: number, name: string) =>
      svc.budgets.create(monthly([food.id], limit, { name })).id;
    spend(food.id, at("2026-11-02"), 800_000);
    const ok = mk(4_000_000, "ok"); // 20 %, dự báo 1,55tr < 4tr
    const warn = mk(1_000_000, "warn"); // đúng 80 %
    const warn2 = mk(900_000, "warn2"); // 88,9 %
    const edge = mk(800_000, "edge"); // đúng 100 % → warn, chưa over
    const over = mk(700_000, "over");
    expect(viewOf(ok).status).toBe("ok");
    expect(viewOf(warn).status).toBe("warn");
    expect(viewOf(warn2).status).toBe("warn");
    expect(viewOf(edge).status).toBe("warn");
    expect(viewOf(over).status).toBe("over");
    expect(viewOf(over).remaining).toBe(-100_000);
    expect(viewOf(over).perDay).toBe(0); // max(0, remaining)
    expect(viewOf(over).pct).toBeCloseTo(114.29, 1);
  });

  it("alert_pct riêng của từng ngân sách", () => {
    const food = cat("Ăn uống");
    spend(food.id, at("2026-11-02"), 500_000);
    const b = svc.budgets.create(
      monthly([food.id], 1_000_000, { alertPct: 50 }),
    );
    expect(viewOf(b.id).status).toBe("warn");
  });

  it("inactive: đợt chưa bắt đầu; ended: đợt đã qua giữ kết quả cuối", () => {
    const food = cat("Ăn uống");
    const future = svc.budgets.create(
      monthly([food.id], 5_000_000, {
        name: "Tết",
        period: "custom",
        startDate: "2026-12-01",
        endDate: "2026-12-05",
      }),
    );
    const f = viewOf(future.id);
    expect(f.status).toBe("inactive");
    expect(f.current).toBeNull();
    expect(f.available).toBeNull();
    expect(f.spent).toBe(0);

    spend(food.id, at("2026-10-02"), 4_600_000);
    const past = svc.budgets.create(
      monthly([food.id], 5_000_000, {
        name: "Đà Lạt",
        period: "custom",
        startDate: "2026-10-01",
        endDate: "2026-10-05",
      }),
    );
    const p = viewOf(past.id);
    expect(p.status).toBe("ended");
    expect(p.current?.firstDay).toBe("2026-10-01");
    expect(p.spent).toBe(4_600_000);
    expect(p.available).toBe(5_000_000);
    expect(p.expected).toBeNull();
    expect(p.perDay).toBeNull();
    expect(p.projected).toBeNull();
    expect(p.daysLeft).toBeNull();
    // đang trong đợt thì không phải ended
    // 4,6tr / 5tr = 92 % ≥ 80 % → warn (chỉ ended khi anchor sau đợt)
    expect(viewOf(past.id, "2026-10-03").status).toBe("warn");
  });

  it("inactive: chưa có hạn mức hiệu lực", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(monthly([food.id], 1_000_000));
    db.update(budgetAmounts)
      .set({ deletedAt: "2026-11-01T00:00:00.000Z" })
      .where(eq(budgetAmounts.budgetId, b.id))
      .run();
    const v = viewOf(b.id);
    expect(v.status).toBe("inactive");
    expect(v.base).toBeNull();
    expect(v.available).toBeNull();
    expect(v.remaining).toBeNull();
    expect(v.pct).toBeNull();
  });

  it("projected null khi elapsed < 0,2; kỳ không chứa hôm nay không có nhịp", () => {
    const food = cat("Ăn uống");
    spend(food.id, at("2026-11-02"), 100_000);
    spend(food.id, at("2026-10-02"), 100_000);
    const b = svc.budgets.create(
      monthly([food.id], 1_000_000, { startDate: "2026-01-01" }),
    );
    // năm: 16/11 đã qua 0,87 → có dự báo; tuần của 16/11: elapsed 0,5/7 = 0,07 < 0,2
    const w = svc.budgets.create(
      monthly([food.id], 700_000, {
        name: "tuần",
        period: "week",
        startDate: "2026-11-01",
      }),
    );
    expect(viewOf(w.id).projected).toBeNull();
    expect(viewOf(w.id).expected).toBe(Math.round(700_000 * (0.5 / 7)));
    // xem tháng 10 (đã qua): chỉ có pct/status
    const past = viewOf(b.id, "2026-10-15");
    expect(past.spent).toBe(100_000);
    expect(past.expected).toBeNull();
    expect(past.perDay).toBeNull();
    expect(past.daysLeft).toBeNull();
    expect(past.status).toBe("ok");
  });
});

describe("ranh giới kỳ theo giờ VN", () => {
  it("tháng: 31/10 23:59:59 thuộc T10, 01/11 00:00:00 thuộc T11", () => {
    const food = cat("Ăn uống");
    spend(food.id, "2026-10-31T23:59:59+07:00", 10);
    spend(food.id, "2026-11-01T00:00:00+07:00", 100);
    // cùng khoảnh khắc ghi bằng UTC vẫn quy về giờ VN
    spend(food.id, "2026-11-30T16:59:59.000Z", 1000); // 30/11 23:59:59 VN
    spend(food.id, "2026-11-30T17:00:00.000Z", 10_000); // 01/12 00:00:00 VN
    const b = svc.budgets.create(
      monthly([food.id], 1_000_000, { startDate: "2026-10-01" }),
    );
    expect(viewOf(b.id, "2026-10-20").spent).toBe(10);
    expect(viewOf(b.id, "2026-11-20").spent).toBe(1100);
    expect(viewOf(b.id, "2026-12-20").spent).toBe(10_000);
  });

  it("tuần: Chủ nhật 23:59:59 thuộc tuần trước, thứ Hai 00:00 mở tuần mới", () => {
    const food = cat("Ăn uống");
    spend(food.id, "2026-11-15T23:59:59+07:00", 10);
    spend(food.id, "2026-11-16T00:00:00+07:00", 100);
    const b = svc.budgets.create(
      monthly([food.id], 1_000_000, {
        period: "week",
        startDate: "2026-11-01",
      }),
    );
    expect(viewOf(b.id, "2026-11-15").spent).toBe(10);
    expect(viewOf(b.id, "2026-11-16").spent).toBe(100);
    expect(viewOf(b.id, "2026-11-22").spent).toBe(100);
  });

  it("đợt: gồm cả ngày cuối", () => {
    const food = cat("Ăn uống");
    spend(food.id, "2026-12-05T23:59:59+07:00", 7);
    spend(food.id, "2026-12-06T00:00:00+07:00", 100);
    const b = svc.budgets.create(
      monthly([food.id], 1000, {
        period: "custom",
        startDate: "2026-12-01",
        endDate: "2026-12-05",
      }),
    );
    expect(viewOf(b.id, "2026-12-03").spent).toBe(7);
  });
});

describe("phạm vi chi (PRD-04 §4.2)", () => {
  it("include / exclude / all; chỉ Chi; không tính checkpoint; danh mục xoá mềm vẫn tính", () => {
    const food = cat("Ăn uống");
    const bills = cat("Hoá đơn");
    const pay = cat("Lương", "income");
    spend(food.id, at("2026-11-02"), 100);
    spend(bills.id, at("2026-11-03"), 1000);
    spend(pay.id, at("2026-11-04"), 50_000);
    svc.checkpoints.create({ at: at("2026-11-05"), amount: 123_456_789 });
    const inc = svc.budgets.create(
      monthly([food.id], 1_000_000, { name: "inc" }),
    );
    const exc = svc.budgets.create(
      monthly([food.id], 1_000_000, { name: "exc", scope: "exclude" }),
    );
    const all = svc.budgets.create(
      monthly([], 1_000_000, { name: "all", scope: "all" }),
    );
    expect(viewOf(inc.id).spent).toBe(100);
    expect(viewOf(exc.id).spent).toBe(1000);
    expect(viewOf(all.id).spent).toBe(1100);

    // danh mục tạo SAU vẫn nằm trong exclude/all, không nằm trong include
    const later = cat("Mới");
    spend(later.id, at("2026-11-06"), 10);
    expect(viewOf(inc.id).spent).toBe(100);
    expect(viewOf(exc.id).spent).toBe(1010);
    expect(viewOf(all.id).spent).toBe(1110);

    // xoá mềm danh mục: lịch sử vẫn đúng ở cả ba chế độ
    svc.categories.softDelete(food.id);
    svc.categories.softDelete(later.id);
    expect(viewOf(inc.id).spent).toBe(100);
    expect(viewOf(exc.id).spent).toBe(1010);
    expect(viewOf(all.id).spent).toBe(1110);

    // giao dịch xoá mềm không tính
    const t = spend(bills.id, at("2026-11-07"), 5);
    svc.transactions.softDelete(t.id);
    expect(viewOf(exc.id).spent).toBe(1010);
  });

  it("include chứa id lạ / danh mục thu: bỏ qua, ngân sách vẫn sống với chi = 0", () => {
    const pay = cat("Lương", "income");
    spend(pay.id, at("2026-11-04"), 50_000);
    const b = svc.budgets.create(
      monthly([pay.id, uuid(999)], 1_000_000, { name: "lạ" }),
    );
    expect(viewOf(b.id).spent).toBe(0);
    expect(svc.budgets.get(b.id).resolvedCategoryIds).toEqual([]);
  });
});

describe("chuyển dư (rollover) qua service", () => {
  function setup(rollover: "none" | "surplus" | "both", sep: number) {
    const food = cat("Ăn uống");
    spend(food.id, at("2026-08-10"), 400_000);
    spend(food.id, at("2026-09-10"), sep);
    spend(food.id, at("2026-10-10"), 500_000);
    spend(food.id, at("2026-11-10"), 200_000);
    return svc.budgets.create(
      monthly([food.id], 1_000_000, { startDate: "2026-08-01", rollover }),
    );
  }
  it("none", () => {
    const v = viewOf(setup("none", 1_800_000).id);
    expect(v.carryIn).toBe(0);
    expect(v.available).toBe(1_000_000);
  });
  it("surplus: T9 vượt không chuyển, T10 dư 500.000 sang T11", () => {
    const v = viewOf(setup("surplus", 1_800_000).id);
    expect(v.carryIn).toBe(500_000);
    expect(v.available).toBe(1_500_000);
    expect(v.remaining).toBe(1_300_000);
  });
  it("both: phần vượt trừ vào kỳ sau", () => {
    const v = viewOf(setup("both", 1_800_000).id);
    expect(v.carryIn).toBe(300_000);
    expect(v.available).toBe(1_300_000);
  });
  it("both với nợ lớn: available âm → pct null, status over", () => {
    const b = setup("both", 3_000_000);
    const old = viewOf(b.id, "2026-10-20");
    expect(old.available).toBe(-400_000);
    expect(old.pct).toBeNull();
    expect(old.status).toBe("over");
    expect(viewOf(b.id).carryIn).toBe(-900_000);
    expect(viewOf(b.id).available).toBe(100_000);
  });
  it("đổi rollover tính lại cả chuỗi", () => {
    const b = setup("none", 1_800_000);
    expect(viewOf(b.id).available).toBe(1_000_000);
    svc.budgets.update(b.id, { rollover: "surplus" });
    expect(viewOf(b.id).available).toBe(1_500_000);
  });
  it("chuỗi dài chỉ cắt ở trần (120 tháng), kết quả vẫn đúng", () => {
    const food = cat("Ăn uống");
    spend(food.id, at("2026-11-10"), 200_000);
    const b = svc.budgets.create(
      monthly([food.id], 1_000_000, {
        startDate: "2000-01-01",
        rollover: "surplus",
      }),
    );
    // 119 kỳ trước, mỗi kỳ dư trọn 1.000.000 (không chi) cộng dồn
    expect(viewOf(b.id).carryIn).toBe(119 * 1_000_000);
    expect(svc.budgets.get(b.id).history).toHaveLength(6);
  });
});

describe("updateBudget", () => {
  it("amount mặc định áp từ kỳ hiện tại, kỳ cũ giữ số cũ", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(
      monthly([food.id], 950_000, { startDate: "2026-10-01" }),
    );
    svc.budgets.update(b.id, { amount: 1_200_000 });
    expect(viewOf(b.id).base).toBe(1_200_000);
    expect(viewOf(b.id, "2026-10-15").base).toBe(950_000);
    expect(
      db
        .select()
        .from(budgetAmounts)
        .where(eq(budgetAmounts.id, budgetAmountId(b.id, "2026-11-01")))
        .get()?.amount,
    ).toBe(1_200_000);
  });

  it("amountFrom next: kỳ hiện tại không đổi, kỳ sau có số mới", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(monthly([food.id], 950_000));
    svc.budgets.update(b.id, { amount: 2_000_000, amountFrom: "next" });
    expect(viewOf(b.id).base).toBe(950_000);
    expect(viewOf(b.id, "2026-12-05").base).toBe(2_000_000);
    expect(
      db
        .select()
        .from(budgetAmounts)
        .where(eq(budgetAmounts.id, budgetAmountId(b.id, "2026-12-01")))
        .get(),
    ).toBeDefined();
  });

  it("cùng kỳ hai lần: trùng id, không đẻ thêm dòng; dòng đã xoá được hồi sinh", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(monthly([food.id], 950_000));
    svc.budgets.update(b.id, { amount: 1_000_000 });
    svc.budgets.update(b.id, { amount: 1_100_000 });
    expect(db.select().from(budgetAmounts).all()).toHaveLength(1);
    expect(viewOf(b.id).base).toBe(1_100_000);
  });

  it("chỉ đổi amount thì không đụng dòng budgets (không ảnh hưởng LWW tên/phạm vi)", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(monthly([food.id], 950_000));
    const before = db.select().from(budgets).where(eq(budgets.id, b.id)).get();
    svc.budgets.update(b.id, { amount: 1_000_000 });
    expect(db.select().from(budgets).where(eq(budgets.id, b.id)).get()).toEqual(
      before,
    );
    const renamed = svc.budgets.update(b.id, { name: "  Ăn uống 2 " });
    expect(renamed.name).toBe("Ăn uống 2");
    expect(renamed.updatedAt > (before?.updatedAt ?? "")).toBe(true);
  });

  it("kiểm budgetShapeIssues trên bản đã gộp", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(monthly([food.id], 950_000));
    expectCode(
      () => svc.budgets.update(b.id, { categoryIds: [] }),
      "VALIDATION",
    );
    expectCode(
      () => svc.budgets.update(b.id, { period: "custom" }),
      "VALIDATION",
    );
    expectCode(
      () => svc.budgets.update(b.id, { endDate: "2026-10-01" }),
      "VALIDATION",
    );
    expectCode(() => svc.budgets.update(b.id, { amount: -1 }), "VALIDATION");
    // thay đổi cùng lúc làm bản gộp hợp lệ
    const ok = svc.budgets.update(b.id, { scope: "all", categoryIds: [] });
    expect(ok.scope).toBe("all");
    // lỗi thì không ghi gì
    expect(svc.budgets.get(b.id).scope).toBe("all");
    expectCode(() => svc.budgets.update(uuid(777), { name: "x" }), "NOT_FOUND");
  });

  it("đợt không có kỳ sau: amountFrom next → VALIDATION", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(
      monthly([food.id], 1000, {
        period: "custom",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      }),
    );
    expectCode(
      () => svc.budgets.update(b.id, { amount: 5, amountFrom: "next" }),
      "VALIDATION",
    );
    svc.budgets.update(b.id, { amount: 5 });
    expect(viewOf(b.id).base).toBe(5);
  });

  it("đổi phạm vi: icon/color null xoá, thiếu thì giữ", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(
      monthly([food.id], 1000, { icon: "restaurant", color: "#112233" }),
    );
    expect(svc.budgets.update(b.id, { name: "A" })).toMatchObject({
      icon: "restaurant",
      color: "#112233",
    });
    expect(svc.budgets.update(b.id, { icon: null })).toMatchObject({
      icon: null,
      color: "#112233",
    });
  });
});

describe("xoá mềm / khôi phục / sắp xếp", () => {
  it("xoá mềm budget + amounts cùng thời điểm; không xoá cứng", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(monthly([food.id], 950_000));
    svc.budgets.update(b.id, { amount: 2_000_000, amountFrom: "next" });
    svc.budgets.softDelete(b.id);
    const row = db.select().from(budgets).get();
    expect(row?.deletedAt).not.toBeNull();
    const amts = db.select().from(budgetAmounts).all();
    expect(amts).toHaveLength(2);
    for (const a of amts) {
      expect(a.deletedAt).toBe(row?.deletedAt);
      expect(a.updatedAt).toBe(row?.deletedAt);
    }
    expect(svc.budgets.list()).toEqual([]);
    expectCode(() => svc.budgets.get(b.id), "NOT_FOUND");
    expectCode(() => svc.budgets.softDelete(b.id), "NOT_FOUND");
  });

  it("restore: chỉ khôi phục amounts xoá cùng lúc với budget", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(monthly([food.id], 950_000));
    svc.budgets.update(b.id, { amount: 2_000_000, amountFrom: "next" });
    // dòng kỳ sau bị xoá từ trước, bằng thời điểm khác
    db.update(budgetAmounts)
      .set({ deletedAt: "2026-11-10T00:00:00.000Z" })
      .where(eq(budgetAmounts.id, budgetAmountId(b.id, "2026-12-01")))
      .run();
    svc.budgets.softDelete(b.id);
    const back = svc.budgets.restore(b.id);
    expect(back.deletedAt).toBeNull();
    const live = db
      .select()
      .from(budgetAmounts)
      .where(eq(budgetAmounts.budgetId, b.id))
      .all()
      .filter((a) => a.deletedAt === null);
    expect(live.map((a) => a.effectiveFrom)).toEqual(["2026-11-01"]);
    expect(viewOf(b.id).base).toBe(950_000);
    // đã sống: trả nguyên trạng, không bump
    expect(svc.budgets.restore(b.id).updatedAt).toBe(back.updatedAt);
    expectCode(() => svc.budgets.restore(uuid(555)), "NOT_FOUND");
  });

  it("reorder: sort_order = vị trí; id lạ → NOT_FOUND; list theo thứ tự", () => {
    const food = cat("Ăn uống");
    const a = svc.budgets.create(monthly([food.id], 1, { name: "A" }));
    const b = svc.budgets.create(monthly([food.id], 1, { name: "B" }));
    const c = svc.budgets.create(monthly([food.id], 1, { name: "C" }));
    expect(svc.budgets.list().map((x) => x.name)).toEqual(["A", "B", "C"]);
    svc.budgets.reorder([c.id, a.id, b.id]);
    expect(svc.budgets.list().map((x) => [x.name, x.sortOrder])).toEqual([
      ["C", 0],
      ["A", 1],
      ["B", 2],
    ]);
    expectCode(() => svc.budgets.reorder([a.id, uuid(888)]), "NOT_FOUND");
    expect(svc.budgets.list().map((x) => x.name)).toEqual(["C", "A", "B"]); // không ghi dở
  });
});

describe("getBudget", () => {
  it("history 6 kỳ, daily luỹ kế, categories, resolvedCategoryIds, amounts", () => {
    const food = cat("Ăn uống");
    const cafe = cat("Cafe");
    const gone = cat("Cũ");
    spend(food.id, at("2026-11-02"), 100);
    spend(cafe.id, at("2026-11-02"), 300);
    spend(gone.id, at("2026-11-16"), 50);
    spend(food.id, at("2026-11-20"), 999); // tương lai so với 16/11, vẫn là dữ liệu có thật
    spend(food.id, at("2026-06-10"), 7);
    spend(food.id, at("2026-09-10"), 70);
    svc.categories.softDelete(gone.id);
    const b = svc.budgets.create(
      monthly([food.id, cafe.id, gone.id], 1000, { startDate: "2026-01-01" }),
    );
    svc.budgets.update(b.id, { amount: 2000 });
    const d = svc.budgets.get(b.id);
    expect(d.history.map((h) => h.period.key)).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(d.history.map((h) => h.spent)).toEqual([7, 0, 0, 70, 0, 1449]);
    expect(d.history.map((h) => h.available)).toEqual([
      1000, 1000, 1000, 1000, 1000, 2000,
    ]);
    expect(d.daily).toHaveLength(30);
    expect(d.daily[1]).toEqual({
      date: "2026-11-02",
      spent: 400,
      cumulative: 400,
    });
    expect(d.daily[15]).toEqual({
      date: "2026-11-16",
      spent: 50,
      cumulative: 450,
    });
    expect(d.daily[16]?.cumulative).toBeNull(); // sau hôm nay
    expect(d.categories).toEqual([
      { categoryId: food.id, amount: 1099 },
      { categoryId: cafe.id, amount: 300 },
      { categoryId: gone.id, amount: 50 },
    ]);
    expect(d.resolvedCategoryIds).toEqual([food.id, cafe.id, gone.id].sort());
    expect(d.amounts).toEqual([
      { effectiveFrom: "2026-01-01", amount: 1000 },
      { effectiveFrom: "2026-11-01", amount: 2000 },
    ]);
    expect(d.spent).toBe(1449);
  });

  it("resolvedCategoryIds của exclude/all gồm cả danh mục chi đã xoá, không gồm danh mục thu", () => {
    const a = cat("A");
    const gone = cat("B");
    cat("Lương", "income");
    svc.categories.softDelete(gone.id);
    const ex = svc.budgets.create(monthly([a.id], 1, { scope: "exclude" }));
    expect(svc.budgets.get(ex.id).resolvedCategoryIds).toEqual([gone.id]);
    const all = svc.budgets.create(
      monthly([], 1, { scope: "all", name: "all" }),
    );
    expect(svc.budgets.get(all.id).resolvedCategoryIds).toEqual(
      [a.id, gone.id].sort(),
    );
  });

  it("anchor sai → VALIDATION; đợt chưa bắt đầu: daily rỗng", () => {
    const food = cat("Ăn uống");
    const b = svc.budgets.create(
      monthly([food.id], 1000, {
        period: "custom",
        startDate: "2026-12-01",
        endDate: "2026-12-05",
      }),
    );
    expect(svc.budgets.get(b.id).daily).toEqual([]);
    expectCode(
      () => svc.budgets.get(b.id, { anchor: "2026-13-40" }),
      "VALIDATION",
    );
    expectCode(() => svc.budgets.list({ anchor: "hôm nay" }), "VALIDATION");
  });
});

describe("suggestBudgetAmount (§4.5)", () => {
  it("ví dụ PRD: trung vị 6 tháng ≈ 0,9tr → 950.000, không bị khoản 17tr kéo", () => {
    const food = cat("Ăn uống");
    const health = cat("Sức khoẻ");
    // 6 tháng đầy đủ gần nhất của 16/11/2026: T5..T10
    const monthsSpend = [
      700_000, 820_000, 910_000, 940_000, 1_100_000, 1_500_000,
    ];
    for (const [i, amt] of monthsSpend.entries()) {
      spend(food.id, at(`2026-${String(i + 5).padStart(2, "0")}-10`), amt);
    }
    spend(health.id, at("2026-07-10"), 17_000_000);
    spend(food.id, at("2026-11-02"), 3_000_000); // kỳ hiện tại chưa đủ → không tính
    // trung vị = (910.000 + 940.000)/2 = 925.000 → làm tròn lên 950.000
    expect(
      svc.budgets.suggestAmount({
        scope: "include",
        categoryIds: [food.id],
        period: "month",
      }),
    ).toBe(950_000);
    // phạm vi all: T7 thành 17,91tr; trung vị = (940k + 1,1tr)/2 = 1,02tr → 1.050.000
    // (trung bình sẽ là ~3,8tr nên trung vị đúng là chống lệch)
    const all = svc.budgets.suggestAmount({
      scope: "all",
      categoryIds: [],
      period: "month",
    });
    expect(all).toBe(1_050_000);
    // exclude food = chỉ health: 5/6 tháng bằng 0
    expect(
      svc.budgets.suggestAmount({
        scope: "exclude",
        categoryIds: [food.id],
        period: "month",
      }),
    ).toBeNull();
  });

  it("làm tròn lên đúng bội 50.000; tuần và năm; không dữ liệu/ custom → null", () => {
    const food = cat("Ăn uống");
    const q = {
      scope: "include" as const,
      categoryIds: [food.id],
      period: "month" as const,
    };
    expect(svc.budgets.suggestAmount(q)).toBeNull(); // chưa có giao dịch nào
    spend(food.id, at("2026-10-10"), 900_000);
    expect(svc.budgets.suggestAmount(q)).toBe(900_000); // đúng bội thì giữ
    spend(food.id, at("2026-10-11"), 1);
    expect(svc.budgets.suggestAmount(q)).toBe(950_000);
    // tuần: 8 tuần đầy đủ gần nhất, chỉ tính từ tuần có giao dịch đầu tiên
    // các tuần từ 05/10 đến 09–15/11: [900.001, 0, 0, 0, 0, 120.000] → trung vị 0 → null
    spend(food.id, at("2026-11-10"), 120_000);
    expect(svc.budgets.suggestAmount({ ...q, period: "week" })).toBeNull();
    for (const d of ["2026-10-14", "2026-10-21", "2026-10-28", "2026-11-04"]) {
      spend(food.id, at(d), 120_000);
    }
    // [900.001, 120k ×5] → trung vị 120.000 → 150.000
    expect(svc.budgets.suggestAmount({ ...q, period: "week" })).toBe(150_000);
    expect(svc.budgets.suggestAmount({ ...q, period: "custom" })).toBeNull();
    expect(svc.budgets.suggestAmount({ ...q, period: "year" })).toBeNull(); // năm 2025 chưa có dữ liệu → 2026 chưa đủ kỳ
    expectCode(
      () =>
        svc.budgets.suggestAmount({
          scope: "include",
          categoryIds: [],
          period: "month",
        }),
      "VALIDATION",
    );
  });
});

describe("getUnbudgetedSpend", () => {
  it("chi tháng này ở danh mục không nằm trong ngân sách nào", () => {
    const food = cat("Ăn uống");
    const taxi = cat("Taxi");
    const gift = cat("Quà");
    spend(food.id, at("2026-11-02"), 100);
    spend(taxi.id, at("2026-11-03"), 300);
    spend(gift.id, at("2026-11-04"), 200);
    spend(gift.id, at("2026-10-31"), 9999); // tháng khác
    svc.budgets.create(monthly([food.id], 1000));
    expect(svc.budgets.unbudgeted()).toEqual({
      amount: 500,
      categories: [
        { categoryId: taxi.id, amount: 300 },
        { categoryId: gift.id, amount: 200 },
      ],
    });
    // ngân sách đợt đã kết thúc không che danh mục
    svc.budgets.create(
      monthly([taxi.id], 1000, {
        name: "đợt",
        period: "custom",
        startDate: "2026-10-01",
        endDate: "2026-10-05",
      }),
    );
    expect(svc.budgets.unbudgeted().amount).toBe(500);
    // ngân sách all che hết
    const all = svc.budgets.create(
      monthly([], 1000, { name: "all", scope: "all" }),
    );
    expect(svc.budgets.unbudgeted()).toEqual({ amount: 0, categories: [] });
    // xoá nó thì hở lại
    svc.budgets.softDelete(all.id);
    expect(svc.budgets.unbudgeted().amount).toBe(500);
    expect(svc.budgets.unbudgeted({ anchor: "2026-10-15" }).amount).toBe(
      9999 + 0,
    );
  });
});

describe("hiệu năng: listBudgets không chạy N câu SQL", () => {
  it("5.000 giao dịch + 10 ngân sách (có chuyển dư) — ngưỡng nới 150 ms", () => {
    const cats = Array.from({ length: 20 }, (_, i) => cat(`Danh mục ${i}`));
    const rows: (typeof transactions.$inferInsert)[] = [];
    for (let i = 0; i < 5000; i++) {
      const day = 1 + (i % 28);
      const mon = 1 + (Math.floor(i / 28) % 11);
      rows.push({
        id: uuid(100_000 + i),
        occurredAt: at(
          `2026-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        ),
        categoryId: cats[i % cats.length]?.id ?? "",
        amount: 10_000 + (i % 97) * 1000,
        note: null,
        updatedAt: "2026-11-16T05:00:00.000Z",
        deletedAt: null,
        origin: "web",
      });
    }
    for (let i = 0; i < rows.length; i += 500) {
      db.insert(transactions)
        .values(rows.slice(i, i + 500))
        .run();
    }
    const ids = (from: number, to: number) =>
      cats.slice(from, to).map((c) => c.id);
    const periods = [
      "month",
      "month",
      "week",
      "year",
      "month",
      "month",
      "week",
      "year",
      "month",
      "month",
    ] as const;
    periods.forEach((period, i) => {
      svc.budgets.create(
        monthly(ids(i, i + 5), 5_000_000, {
          name: `NS ${i}`,
          period,
          startDate: "2020-01-01",
          scope: i % 3 === 0 ? "exclude" : i % 3 === 1 ? "include" : "all",
          rollover: i % 2 === 0 ? "both" : "surplus",
        }),
      );
    });
    svc.budgets.list(); // khởi động
    const runs: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const out = svc.budgets.list();
      runs.push(performance.now() - t0);
      expect(out).toHaveLength(10);
    }
    runs.sort((a, b) => a - b);
    const med = runs[2] ?? 0;
    console.log(
      `[perf] listBudgets 5000 tx + 10 budgets: median ${med.toFixed(1)} ms, runs ${runs.map((r) => r.toFixed(1)).join("/")}`,
    );
    expect(med).toBeLessThan(150);
  });
});
