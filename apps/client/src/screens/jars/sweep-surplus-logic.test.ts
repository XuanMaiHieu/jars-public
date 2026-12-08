import type { JarDetail, JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  computeSweepPreview,
  computeSweepSurplusModel,
  SWEEP_NOTE_PREFIX,
} from "./sweep-surplus-logic";

function makeSaving(): JarView {
  return {
    id: "saving-1",
    name: "Tăng trưởng",
    icon: "potted_plant",
    color: "#22C55E",
    kind: "saving",
    parentId: null,
    startDate: "2026-01-01",
    target: null,
    deadline: null,
    feedBps: null,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-12-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance: 77_700_000,
    monthIn: 5_000_000,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
  };
}

function makeDetail(over: Partial<JarDetail> = {}): JarDetail {
  return {
    id: "spend-1",
    name: "Thiết yếu",
    icon: "home",
    color: "#22C55E",
    kind: "spend",
    parentId: null,
    startDate: "2026-01-01",
    target: null,
    deadline: null,
    feedBps: null,
    monthlyLimit: 4_000_000,
    status: "active",
    sortOrder: 1,
    updatedAt: "2026-12-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance: 8_200_000,
    monthIn: 7_000_000,
    monthSpent: 1_850_000,
    monthOut: 1_850_000,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    bills: {
      month: "2026-12",
      reserved: 3_200_000,
      available: 5_000_000,
      items: [],
    },
    categoryIds: [],
    entries: [],
    entryPeers: {},
    transactions: [],
    history: [
      { month: "2026-11", balance: 1_200_000 },
      { month: "2026-12", balance: 8_200_000 },
    ],
    ...over,
  };
}

describe("computeSweepSurplusModel", () => {
  it("hiện pill nổi bật Dồn 1,2tr và tối đa 2 chip khi có dư tháng trước", () => {
    const model = computeSweepSurplusModel({
      jar: makeDetail(),
      savingJar: makeSaving(),
      month: "2026-12",
    });
    expect(model).toMatchObject({
      freeBalance: 5_000_000,
      prevMonthSurplus: 1_200_000,
      alreadySweptThisMonth: false,
      emphasized: true,
      pillLabel: "Dồn 1,2tr",
      defaultAmount: 1_200_000,
      defaultNote: `${SWEEP_NOTE_PREFIX}11/2026 về Tăng trưởng`,
    });
    expect(model?.chips).toEqual([
      {
        key: "prev-surplus",
        label: "Dư tháng trước · 1,2tr",
        amount: 1_200_000,
      },
      {
        key: "all-free",
        label: "Tất cả ngoài cố định · 5tr",
        amount: 5_000_000,
      },
    ]);
  });

  it("chuyển sang Dồn dư dịu hơn khi tháng này đã từng chốt dư về Tăng trưởng", () => {
    const model = computeSweepSurplusModel({
      jar: makeDetail({
        entries: [
          {
            id: "e1",
            jarId: "spend-1",
            kind: "transfer",
            amount: -1_200_000,
            occurredAt: "2026-12-01T10:00:00+07:00",
            sourceTxId: null,
            transferGroup: "tg1",
            note: "Chốt dư tháng 11/2026 về Tăng trưởng",
            updatedAt: "2026-12-01T10:00:00Z",
            deletedAt: null,
            origin: "web",
          },
        ],
        entryPeers: {
          e1: [{ jarId: "saving-1", amount: 1_200_000 }],
        },
      }),
      savingJar: makeSaving(),
      month: "2026-12",
    });
    expect(model?.alreadySweptThisMonth).toBe(true);
    expect(model?.emphasized).toBe(false);
    expect(model?.pillLabel).toBe("Dồn dư");
  });

  it("ẩn pill khi không còn tiền ngoài cố định hoặc không phải hũ spend", () => {
    expect(
      computeSweepSurplusModel({
        jar: makeDetail({ balance: 3_000_000 }),
        savingJar: makeSaving(),
        month: "2026-12",
      }),
    ).toBeNull();
    expect(
      computeSweepSurplusModel({
        jar: makeDetail({ kind: "saving" }),
        savingJar: makeSaving(),
        month: "2026-12",
      }),
    ).toBeNull();
  });
});

describe("computeSweepPreview", () => {
  it("tính đúng số dư trước/sau và cảnh báo khi chạm tiền giữ cố định", () => {
    const p1 = computeSweepPreview(makeDetail(), makeSaving(), 1_200_000);
    expect(p1).toEqual({
      fromBefore: 8_200_000,
      fromAfter: 7_000_000,
      toBefore: 77_700_000,
      toAfter: 78_900_000,
      touchesReserved: false,
      exceedsBalance: false,
    });

    const p2 = computeSweepPreview(makeDetail(), makeSaving(), 6_000_000);
    expect(p2.touchesReserved).toBe(true);
    expect(p2.exceedsBalance).toBe(false);
  });
});
