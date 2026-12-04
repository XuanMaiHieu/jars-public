import type {
  IncomeRule,
  JarDetail,
  JarView,
  TransactionListItem,
} from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildLedgerDetailModel,
  buildReverseTransferNote,
  formatLedgerFullWhen,
  formatOriginStamp,
} from "./jar-ledger-detail-logic";
import { buildJarLedgerDays } from "./jars-logic";

function makeJar(over: Partial<JarView> = {}): JarView {
  return {
    id: "j-tt",
    name: "Tăng trưởng",
    icon: "potted_plant",
    color: "#5ED39A",
    kind: "saving",
    parentId: null,
    startDate: "2026-12-01",
    target: null,
    deadline: null,
    feedBps: null,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-12-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance: 81_354_257,
    monthIn: 1_966_000,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    ...over,
  };
}

const tyJar = makeJar({
  id: "j-ty",
  name: "Thiết yếu",
  icon: "home",
  color: "#67D4F0",
  kind: "spend",
  sortOrder: 1,
});
const dpJar = makeJar({
  id: "j-dp",
  name: "Dự phòng",
  icon: "umbrella",
  color: "#86AEFF",
  kind: "spend",
  sortOrder: 2,
});

const allJarsById = new Map<string, JarView>([
  [tyJar.id, tyJar],
  [dpJar.id, dpJar],
  ["j-tt", makeJar()],
]);

describe("jar-ledger-detail-logic", () => {
  it("định dạng thời điểm đầy đủ và ghi chú hoàn lại", () => {
    expect(formatLedgerFullWhen("2026-12-01T10:12:00+07:00")).toBe(
      "Thứ Ba, 01/12/2026 · 10:12",
    );
    expect(formatOriginStamp("web", "2026-12-01T03:12:00.000Z")).toBe(
      "Web · 10:12 01/12",
    );
    expect(formatOriginStamp("android", "2026-12-01T01:16:00.000Z")).toBe(
      "Android · 08:16 01/12",
    );
    expect(buildReverseTransferNote("ăn sáng")).toBe("Hoàn lại: ăn sáng");
    expect(buildReverseTransferNote(null)).toBe("Hoàn lại");
  });

  it("dựng model cho transfer: đủ luồng TỪ/SANG, ghi chú không cắt và hành động chuyển ngược", () => {
    const longNote =
      "Điều chỉnh khởi tạo: ăn sáng 01/12 đã trừ trước khi chia\nDòng thứ hai ghi chú rất dài để kiểm tra không cắt.";
    const detail: JarDetail = {
      ...makeJar(),
      categoryIds: [],
      history: [
        { month: "2026-11", balance: 79_388_257 },
        { month: "2026-12", balance: 79_398_257 },
      ],
      entries: [
        {
          id: "e-xfer",
          jarId: "j-tt",
          kind: "transfer",
          amount: 10_000,
          occurredAt: "2026-12-01T10:12:00+07:00",
          sourceTxId: null,
          transferGroup: "g1",
          note: longNote,
          updatedAt: "2026-12-01T03:12:00.000Z",
          deletedAt: null,
          origin: "web",
        },
      ],
      entryPeers: {
        "e-xfer": [{ jarId: "j-ty", amount: -10_000, jarName: "Thiết yếu" }],
      },
      transactions: [],
    };
    const row = buildJarLedgerDays(detail, allJarsById).days[0]?.rows[0];
    expect(row).toBeDefined();
    const model = buildLedgerDetailModel({
      row: row as NonNullable<typeof row>,
      jar: detail,
      allJarsById,
      fallbackColor: "#F5B83D",
      neutralColor: "#AEB6C4",
      incomeColor: "#4BD99A",
    });

    expect(model.title).toBe("Nhận chuyển từ Thiết yếu");
    expect(model.amountText).toBe("+10.000");
    expect(model.whenText).toBe("Thứ Ba, 01/12/2026 · 10:12");
    expect(model.note).toBe(longNote);
    expect(model.flow).toHaveLength(2);
    expect(model.flow[0]).toMatchObject({
      role: "TỪ",
      name: "Thiết yếu",
      deltaText: "−10.000",
    });
    expect(model.flow[1]).toMatchObject({
      role: "SANG",
      name: "Tăng trưởng (hũ này)",
      beforeText: "79.388.257",
      afterText: "79.398.257",
      deltaText: "+10.000",
    });
    expect(model.actions[0]).toMatchObject({
      kind: "open-jar",
      jarId: "j-ty",
      label: "Mở Thiết yếu",
    });
    expect(model.actions[1]).toMatchObject({
      kind: "reverse-transfer",
      fromJarId: "j-tt",
      toJarId: "j-ty",
      amount: 10_000,
      note: buildReverseTransferNote(longNote),
    });
  });

  it("dựng model cho allocate: hiện nguồn thu, bảng đã chia vào các hũ, công thức và hành động", () => {
    const detail: JarDetail = {
      ...makeJar(),
      categoryIds: [],
      history: [
        { month: "2026-11", balance: 79_398_257 },
        { month: "2026-12", balance: 81_354_257 },
      ],
      entries: [
        {
          id: "e-alloc",
          jarId: "j-tt",
          kind: "allocate",
          amount: 1_956_000,
          occurredAt: "2026-12-05T09:02:00+07:00",
          sourceTxId: "tx-inc-1",
          transferGroup: null,
          note: null,
          updatedAt: "2026-12-05T02:02:00.000Z",
          deletedAt: null,
          origin: "web",
        },
      ],
      entryPeers: {
        "e-alloc": [
          { jarId: "j-ty", amount: 6_300_000, jarName: "Thiết yếu" },
          { jarId: "j-dp", amount: 650_000, jarName: "Dự phòng" },
        ],
      },
      transactions: [],
    };
    const incomeTx: TransactionListItem = {
      id: "tx-inc-1",
      occurredAt: "2026-12-05T09:00:00+07:00",
      categoryId: "cat-luong",
      amount: 8_906_000,
      note: null,
      updatedAt: "2026-12-05T02:00:00.000Z",
      deletedAt: null,
      origin: "web",
      category: {
        name: "Lương IT",
        type: "income",
        icon: "payments",
        color: "#4BD99A",
      },
    };
    const rule: IncomeRule = {
      id: "r1",
      name: "Lương IT",
      categoryIds: ["cat-luong"],
      lines: [
        { jarId: "j-ty", kind: "fixed", value: 6_300_000 },
        { jarId: "j-dp", kind: "fixed", value: 650_000 },
        { jarId: "j-tt", kind: "remainder" },
      ],
      autoApply: false,
      sortOrder: 0,
      updatedAt: "2026-12-01T00:00:00Z",
      deletedAt: null,
      origin: "web",
    };

    const row = buildJarLedgerDays(detail, allJarsById).days[0]?.rows[0];
    const model = buildLedgerDetailModel({
      row: row as NonNullable<typeof row>,
      jar: detail,
      allJarsById,
      incomeTransactionsById: new Map([[incomeTx.id, incomeTx]]),
      incomeRules: [rule],
      fallbackColor: "#F5B83D",
      neutralColor: "#AEB6C4",
      incomeColor: "#4BD99A",
    });

    expect(model.title).toBe("Nạp từ Lương IT");
    expect(model.splitTitle).toBe("Khoản thu này đã chia vào");
    expect(model.split).toHaveLength(3);
    expect(model.split.find((s) => s.jarId === "j-tt")).toMatchObject({
      isCurrent: true,
      ruleText: "phần còn lại",
      amountText: "1.956.000",
    });
    expect(model.facts[0]).toEqual({ label: "Công thức", value: "Lương IT" });
    expect(model.actions.map((a) => a.kind)).toEqual([
      "open-tx",
      "resplit-income",
    ]);
  });

  it("dựng model cho seed, release và expense", () => {
    const detail: JarDetail = {
      ...tyJar,
      categoryIds: ["cat-an"],
      history: [
        { month: "2026-11", balance: 0 },
        { month: "2026-12", balance: 5_490_000 },
      ],
      entries: [
        {
          id: "e-seed",
          jarId: "j-ty",
          kind: "seed",
          amount: 6_000_000,
          occurredAt: "2026-12-01T10:11:00+07:00",
          sourceTxId: null,
          transferGroup: null,
          note: null,
          updatedAt: "2026-12-01T03:11:00.000Z",
          deletedAt: null,
          origin: "web",
        },
        {
          id: "e-rel",
          jarId: "j-ty",
          kind: "release",
          amount: -500_000,
          occurredAt: "2026-12-02T11:00:00+07:00",
          sourceTxId: null,
          transferGroup: null,
          note: "Trả bớt",
          updatedAt: "2026-12-02T04:00:00.000Z",
          deletedAt: null,
          origin: "web",
        },
      ],
      entryPeers: {
        "e-seed": [
          { jarId: "j-tt", amount: 79_388_257, jarName: "Tăng trưởng" },
        ],
      },
      transactions: [
        {
          id: "tx-exp-1",
          occurredAt: "2026-12-01T08:15:00+07:00",
          categoryId: "cat-an",
          amount: 10_000,
          note: "Bánh mì + sữa đậu",
          updatedAt: "2026-12-01T01:16:00.000Z",
          deletedAt: null,
          origin: "android",
          overridden: true,
          category: {
            name: "Ăn sáng",
            type: "expense",
            icon: "free_breakfast",
            color: "#F7B267",
          },
        },
      ],
    };

    const ledger = buildJarLedgerDays(detail, allJarsById);
    const relRow = ledger.days[0]?.rows[0];
    const seedRow = ledger.days[1]?.rows.find((r) => r.entryKind === "seed");
    const expRow = ledger.days[1]?.rows.find((r) => r.kind === "expense");

    const seedModel = buildLedgerDetailModel({
      row: seedRow as NonNullable<typeof seedRow>,
      jar: detail,
      allJarsById,
      fallbackColor: "#F5B83D",
      neutralColor: "#AEB6C4",
      incomeColor: "#4BD99A",
    });
    expect(seedModel.title).toBe("Chia số dư ban đầu");
    expect(seedModel.splitTitle).toBe("Số dư 85.388.257 đã chia vào");
    expect(seedModel.facts[0]).toEqual({
      label: "Bắt đầu tính chi từ",
      value: "01/12/2026",
    });
    expect(seedModel.actions.map((a) => a.kind)).toEqual(["close"]);

    const relModel = buildLedgerDetailModel({
      row: relRow as NonNullable<typeof relRow>,
      jar: detail,
      allJarsById,
      fallbackColor: "#F5B83D",
      neutralColor: "#AEB6C4",
      incomeColor: "#4BD99A",
    });
    expect(relModel.title).toBe("Trả về Chưa chia");
    expect(relModel.flow.map((f) => f.role)).toEqual(["TỪ", "SANG"]);
    expect(relModel.actions.map((a) => a.kind)).toEqual(["close"]);

    const expModel = buildLedgerDetailModel({
      row: expRow as NonNullable<typeof expRow>,
      jar: detail,
      allJarsById,
      fallbackColor: "#F5B83D",
      neutralColor: "#AEB6C4",
      incomeColor: "#4BD99A",
    });
    expect(expModel.title).toBe("Ăn sáng");
    expect(expModel.amountTone).toBe("exp");
    expect(expModel.facts.find((f) => f.label === "Tính vào hũ")?.value).toBe(
      "Thiết yếu · gắn riêng",
    );
    expect(expModel.actions.map((a) => a.kind)).toEqual([
      "change-expense-jar",
      "open-tx",
    ]);
  });
});
