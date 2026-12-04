import type {
  LoanEntryListItem,
  LoanLikeTransaction,
  LoanView,
} from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  bannerDetail,
  candidateRows,
  convertDueNote,
  convertInput,
  convertIssue,
  convertLabel,
  dueLabel,
  entryEffect,
  entryRow,
  groupLoans,
  loanDayRow,
  loanSubline,
  loanTotals,
  newEntryId,
  paidPercent,
  personSuggestions,
  quickAmounts,
  toLoanInput,
  validateLoanForm,
} from "./loans-logic";

function loan(over: Partial<LoanView>): LoanView {
  return {
    id: "l1",
    direction: "lend",
    person: "Người mượn A",
    note: null,
    dueDate: null,
    updatedAt: "2026-11-17T10:00:00+07:00",
    deletedAt: null,
    origin: "app",
    principal: 1_000_000,
    repaid: 0,
    forgiven: 0,
    outstanding: 1_000_000,
    status: "open",
    daysToDue: null,
    firstAt: "2026-11-10T08:00:00+07:00",
    lastAt: "2026-11-10T08:00:00+07:00",
    entryCount: 1,
    ...over,
  } as LoanView;
}

describe("groupLoans", () => {
  it("tách Đang mở / Đã xong; hạn gần nhất lên trước, không hạn xếp sau", () => {
    const g = groupLoans([
      loan({ id: "none", lastAt: "2026-11-16T00:00:00+07:00" }),
      loan({ id: "late", dueDate: "2026-12-01" }),
      loan({ id: "soon", dueDate: "2026-11-20", status: "due_soon" }),
      loan({ id: "done", status: "settled", outstanding: 0 }),
    ]);
    expect(g.open.map((l) => l.id)).toEqual(["soon", "late", "none"]);
    expect(g.done.map((l) => l.id)).toEqual(["done"]);
  });
});

describe("dueLabel", () => {
  it("còn n ngày / hôm nay / quá hạn n ngày / không hạn / đã xong", () => {
    const due = (daysToDue: number, status: LoanView["status"]) =>
      dueLabel({ dueDate: "2026-11-20", daysToDue, status });
    expect(due(3, "due_soon")).toMatchObject({
      text: "Hẹn 20/11 · còn 3 ngày",
      color: "warn",
    });
    expect(due(10, "open")).toMatchObject({
      text: "Hẹn 20/11 · còn 10 ngày",
      color: "tx2",
    });
    expect(due(0, "due_soon").text).toBe("Hẹn 20/11 · hôm nay");
    expect(due(-2, "overdue")).toMatchObject({
      text: "Hẹn 20/11 · quá hạn 2 ngày",
      color: "err",
    });
    expect(
      dueLabel({ dueDate: null, daysToDue: null, status: "open" }).text,
    ).toBe("Không hẹn trả");
    expect(
      dueLabel({ dueDate: "2026-11-20", daysToDue: null, status: "settled" })
        .text,
    ).toBe("Đã xong");
  });
});

describe("quickAmounts", () => {
  it("một nửa làm tròn nghìn, trả hết = còn nợ", () => {
    expect(quickAmounts(5_920_000)).toEqual({
      half: 2_960_000,
      all: 5_920_000,
    });
    expect(quickAmounts(1_234_000)).toEqual({ half: 617_000, all: 1_234_000 });
    expect(quickAmounts(1_500_000).half).toBe(750_000);
    // 2.500 / 2 = 1.250 → làm tròn nghìn = 1.000
    expect(quickAmounts(2_500).half).toBe(1_000);
  });
  it("bỏ nút Một nửa khi không có nghĩa", () => {
    expect(quickAmounts(1_000).half).toBeNull();
    expect(quickAmounts(500).half).toBeNull();
  });
});

describe("paidPercent / loanSubline / loanTotals", () => {
  it("tính % đã trả gồm cả phần xoá nợ", () => {
    expect(paidPercent({ principal: 1000, outstanding: 750 })).toBe(25);
    expect(paidPercent({ principal: 1000, outstanding: 0 })).toBe(100);
    expect(paidPercent({ principal: 0, outstanding: 0 })).toBe(0);
  });
  it("dòng phụ theo số lần ghi", () => {
    expect(loanSubline(loan({}))).toBe("Cho mượn · 10/11/2026");
    expect(
      loanSubline(
        loan({ entryCount: 5, firstAt: "2024-03-17T09:00:00+07:00" }),
      ),
    ).toBe("Cho mượn · 5 lần ghi, từ 17/03/2024");
  });
  it("tổng hai chiều, chỉ khoản đang mở", () => {
    const t = loanTotals([
      loan({ outstanding: 5_000_000, dueDate: "2026-11-20" }),
      loan({ id: "b", person: "người mượn a", outstanding: 100 }),
      loan({ id: "c", direction: "borrow", outstanding: 300 }),
      loan({ id: "d", status: "settled", outstanding: 0 }),
    ]);
    expect(t).toMatchObject({
      owedToMe: 5_000_100,
      owedToMePeople: 1,
      owedToMeNearest: "2026-11-20",
      iOwe: 300,
      iOwePeople: 1,
      iOweNearest: null,
    });
  });
});

describe("entryEffect / entryRow", () => {
  it("dấu tác động số dư theo chiều", () => {
    expect(entryEffect("lend", "principal", 10)).toBe(-10);
    expect(entryEffect("lend", "repayment", 10)).toBe(10);
    expect(entryEffect("borrow", "principal", 10)).toBe(10);
    expect(entryEffect("borrow", "repayment", 10)).toBe(-10);
    expect(entryEffect("lend", "forgive", 10)).toBe(0);
  });
  it("dòng thời gian: trả, gốc, xoá nợ", () => {
    const l = { person: "A", direction: "lend" as const };
    const base = { id: "e", occurredAt: "2026-11-17T09:00:00+07:00" };
    expect(
      entryRow({ ...base, kind: "repayment", amount: 500_000, note: null }, l),
    ).toMatchObject({
      title: "A trả",
      amountText: "+500.000",
      tone: "inc",
      sub: "17/11/2026 · Số dư +500.000",
    });
    expect(
      entryRow({ ...base, kind: "principal", amount: 100_000, note: "ghi" }, l),
    ).toMatchObject({ title: "ghi", amountText: "−100.000", tone: "tx" });
    expect(
      entryRow({ ...base, kind: "forgive", amount: 42_000, note: null }, l),
    ).toMatchObject({
      title: "Xoá nợ",
      amountText: "42.000",
      sub: "17/11/2026 · Số dư không đổi",
    });
  });
  it("newEntryId tìm lần ghi mới", () => {
    expect(newEntryId([{ id: "a" }], [{ id: "b" }, { id: "a" }])).toBe("b");
    expect(newEntryId([{ id: "a" }], [{ id: "a" }])).toBeNull();
  });
});

function candidate(
  id: string,
  amount: number,
  person: string | null,
  dueDate: string | null,
  note = "Người mượn A",
): LoanLikeTransaction {
  return {
    transaction: {
      id,
      amount,
      note,
      occurredAt: "2026-11-10T08:00:00+07:00",
      category: { name: "Đột xuất", type: "expense", icon: null, color: null },
    },
    person,
    dueDate,
  } as unknown as LoanLikeTransaction;
}

describe("chuyển dữ liệu cũ", () => {
  const cands = [
    candidate("t1", 5_000_000, "Người mượn A", "2026-11-20"),
    candidate("t2", 920_000, "Người mượn A", null),
  ];
  it("map candidate → dòng, mặc định tick hết, giữ hạn trả", () => {
    const rows = candidateRows(cands);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.on)).toBe(true);
    expect(rows[0]).toMatchObject({
      transactionId: "t1",
      person: "Người mượn A",
      dueDate: "2026-11-20",
      sub: "Đột xuất · 10/11/2026",
    });
    expect(convertLabel(rows)).toBe("Chuyển 2 giao dịch · 5.920.000");
    expect(convertDueNote(rows)).toBe(
      'Ghi chú "hẹn trả 20/11" → đặt hạn trả 20/11/2026.',
    );
    expect(bannerDetail(cands)).toContain("tổng 5.920.000");
  });
  it("bỏ tick thì không vào input; tên được cắt khoảng trắng", () => {
    const rows = candidateRows(cands);
    rows[1] = { ...rows[1], on: false } as (typeof rows)[number];
    rows[0] = { ...rows[0], person: "  Chị B " } as (typeof rows)[number];
    expect(convertInput(rows)).toEqual({
      items: [{ transactionId: "t1", person: "Chị B", dueDate: "2026-11-20" }],
    });
    expect(convertLabel(rows)).toBe("Chuyển 1 giao dịch · 5.000.000");
  });
  it("chặn khi chưa chọn hoặc thiếu tên", () => {
    const rows = candidateRows([candidate("t3", 1000, null, null)]);
    expect(convertIssue(rows)).toMatch(/tên người/);
    expect(convertIssue(rows.map((r) => ({ ...r, on: false })))).toMatch(
      /ít nhất/,
    );
    expect(convertIssue(candidateRows(cands))).toBeNull();
  });
});

describe("dòng ở màn Tháng", () => {
  const item = (over: Partial<LoanEntryListItem>): LoanEntryListItem =>
    ({
      id: "e1",
      loanId: "l1",
      kind: "principal",
      amount: 200_000,
      occurredAt: "2026-11-10T08:00:00+07:00",
      note: null,
      loan: { person: "A", direction: "lend" },
      balanceEffect: -200_000,
      ...over,
    }) as LoanEntryListItem;
  it("số tiền có dấu theo balanceEffect, nhãn không tính chi/thu và badge/note", () => {
    expect(loanDayRow(item({}))).toMatchObject({
      title: "Cho A mượn",
      badge: "Cho mượn",
      icon: "handshake",
      note: null,
      amountText: "−200.000",
      sub: "Cho mượn · không tính chi/thu",
      mobileSub: "Cho mượn · không tính chi/thu",
      desktopNote: "Không tính vào Thu/Chi",
      balanceCaption: "chỉ đổi số dư",
      tone: "tx2",
    });
    expect(
      loanDayRow(
        item({
          kind: "repayment",
          balanceEffect: 200_000,
          note: "  Trả tiền ăn  ",
        }),
      ),
    ).toMatchObject({
      title: "A trả",
      badge: "Thu nợ",
      icon: "handshake",
      note: "Trả tiền ăn",
      mobileSub: "Trả tiền ăn · không tính chi/thu",
      desktopNote: "Trả tiền ăn · Không tính thu/chi",
      amountText: "+200.000",
      tone: "inc",
    });
    expect(
      loanDayRow(item({ kind: "forgive", balanceEffect: 0 })),
    ).toMatchObject({
      badge: "Xoá nợ",
      icon: "do_not_disturb_on",
      amountText: "200.000",
      balanceCaption: "không đổi số dư",
    });
  });
});

describe("form thêm khoản", () => {
  const base = {
    direction: "lend" as const,
    person: " A ",
    amount: 500_000,
    occurredAt: "2026-11-17T10:00:00+07:00",
    dueText: "",
    note: " ",
  };
  it("kiểm tên, số tiền, hạn", () => {
    expect(validateLoanForm(base)).toEqual({});
    expect(
      validateLoanForm({
        ...base,
        person: "",
        amount: 0,
        dueText: "31/02/2026",
      }),
    ).toEqual({
      person: expect.any(String),
      amount: expect.any(String),
      due: expect.any(String),
    });
  });
  it("dựng LoanInput", () => {
    expect(toLoanInput({ ...base, dueText: "20/11/2026" })).toEqual({
      direction: "lend",
      person: "A",
      amount: 500_000,
      occurredAt: "2026-11-17T10:00:00+07:00",
      dueDate: "2026-11-20",
      note: null,
    });
  });
  it("gợi ý người đã dùng", () => {
    const s = personSuggestions(
      [
        loan({ outstanding: 5_000_000 }),
        loan({ id: "x", person: "người mượn a", outstanding: 0 }),
        loan({ id: "y", person: "Chị B", outstanding: 0 }),
      ],
      "",
    );
    expect(s.map((x) => x.label)).toEqual([
      "Người mượn A · đang nợ 5.000.000",
      "Chị B",
    ]);
    expect(personSuggestions([loan({})], "người mượn a")).toEqual([]);
    expect(personSuggestions([loan({})], "mượn")).toHaveLength(1);
  });
});
