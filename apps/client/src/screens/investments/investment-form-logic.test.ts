import {
  type InvestmentEntry,
  type InvestmentView,
  JarsError,
} from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  basePositionForForm,
  buildFormCta,
  computeEntryTotal,
  computeGrowthImpact,
  formatChiQty,
  formatInvestmentActionError,
  formatQtyChiInput,
  formatVndDigitsInput,
  normalizeQtyChiInput,
  parsePositiveVndInput,
  parseQtyChiInput,
  previewRealizedPnl,
  resolveDesktopFormKeyAction,
  resolveFormTargetSeed,
  setTenth,
  shouldAutoComputeEntryTotal,
  shouldAutofocusDesktopQty,
  stepWholeChi,
  tenthChips,
  validateInvestmentForm,
  wholeChips,
} from "./investment-form-logic";

const makePosition = (
  overrides: Partial<InvestmentView> = {},
): InvestmentView => ({
  id: "inv-1",
  asset: "gold",
  product: "ring",
  provider: "phuquy",
  name: "Nhẫn tròn 999.9 · Phú Quý",
  note: null,
  sortOrder: 0,
  updatedAt: "2026-12-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
  heldMilli: 4300,
  cost: 58_372_500,
  avgCostPerChi: 13_575_000,
  avgCostPerUnit: 13_575_000,
  realizedPnl: 0,
  totalBought: 58_372_500,
  totalSold: 0,
  investNet: -58_372_500,
  price: {
    date: "2026-12-01",
    buy: 13_650_000,
    sell: 14_050_000,
    fetchedAt: "2026-12-01T07:20:00Z",
    stale: false,
  },
  noPrice: false,
  value: 58_695_000,
  unrealizedPnl: 322_500,
  unrealizedPct: (322_500 / 58_372_500) * 100,
  todayChange: 430_000,
  entryCount: 3,
  firstAt: "2026-10-01T09:00:00+07:00",
  lastAt: "2026-11-15T09:00:00+07:00",
  ...overrides,
});

describe("parseQtyChiInput, normalizeQtyChiInput, formatChiQty", () => {
  it("parse '1,1', '1.1', '2', '0,3', '0,25' không dùng float", () => {
    expect(parseQtyChiInput("1,1")).toBe(1100);
    expect(parseQtyChiInput("1.1")).toBe(1100);
    expect(parseQtyChiInput("2")).toBe(2000);
    expect(parseQtyChiInput("0,3")).toBe(300);
    expect(parseQtyChiInput("0,25")).toBe(250);
    expect(parseQtyChiInput(",5")).toBe(500);
    expect(parseQtyChiInput(".5")).toBe(500);
    expect(parseQtyChiInput("1,")).toBeNull();
    expect(parseQtyChiInput("0")).toBeNull();
    expect(parseQtyChiInput("-1")).toBeNull();
    expect(parseQtyChiInput("1,1234")).toBeNull();
    expect(parseQtyChiInput("abc")).toBeNull();
  });

  it("normalizeQtyChiInput đổi dấu chấm sang dấu phẩy và bỏ số 0 thừa", () => {
    expect(normalizeQtyChiInput("1.1")).toBe("1,1");
    expect(normalizeQtyChiInput("02")).toBe("2");
    expect(normalizeQtyChiInput("0,3")).toBe("0,3");
  });

  it("formatQtyChiInput và formatChiQty hiển thị dạng dấu phẩy", () => {
    expect(formatQtyChiInput(2000)).toBe("2");
    expect(formatQtyChiInput(1100)).toBe("1,1");
    expect(formatQtyChiInput(250)).toBe("0,25");
    expect(formatQtyChiInput(0)).toBe("");
    expect(formatChiQty(0)).toBe("0");
    expect(formatChiQty(4300)).toBe("4,3");
    expect(formatChiQty(10_000)).toBe("10");
  });
});

describe("stepWholeChi, setTenth, wholeChips, tenthChips", () => {
  it("stepWholeChi đổi 1 chỉ giữ phần lẻ, 1,0−1→0, 0,4−1 giữ nguyên, bán kẹp maxMilli", () => {
    expect(stepWholeChi(2300, 1)).toBe(3300);
    expect(stepWholeChi(1700, -1)).toBe(700);
    expect(stepWholeChi(1000, -1)).toBe(0);
    expect(stepWholeChi(400, -1)).toBe(400);
    expect(stepWholeChi(0, -1)).toBe(0);
    expect(stepWholeChi(0, 1)).toBe(1000);
    // Bán kẹp về đúng số đang giữ (4,3 chỉ)
    expect(stepWholeChi(3700, 1, 4300)).toBe(4300);
    expect(stepWholeChi(4300, 1, 4300)).toBe(4300);
  });

  it("setTenth giữ phần nguyên và đặt phần mười, chặn 0 và vượt maxMilli", () => {
    expect(setTenth(2700, 1)).toBe(2100);
    expect(setTenth(2700, 0)).toBe(2000);
    expect(setTenth(400, 0)).toBe(400); // không cho về 0
    expect(setTenth(4100, 5, 4300)).toBe(4100); // 4,5 > 4,3 bị chặn
    expect(setTenth(4100, 3, 4300)).toBe(4300);
  });

  it("wholeChips cho mua (1/2/5/10) và bán (1/2/Tất cả X, tắt chip vượt số giữ)", () => {
    const buy = wholeChips("mua", 2000, 0);
    expect(buy.map((c) => c.label)).toEqual(["1", "2", "5", "10"]);
    expect(buy[1]?.selected).toBe(true);
    expect(buy.every((c) => !c.disabled)).toBe(true);

    const sell = wholeChips("ban", 4300, 4300);
    expect(sell.map((c) => c.label)).toEqual(["1", "2", "Tất cả 4,3"]);
    expect(sell[2]?.selected).toBe(true);
    expect(sell.every((c) => !c.disabled)).toBe(true);

    const sellSmall = wholeChips("ban", 1500, 1500);
    expect(sellSmall.map((c) => c.label)).toEqual(["1", "2", "Tất cả 1,5"]);
    expect(sellSmall[0]?.disabled).toBe(false);
    expect(sellSmall[1]?.disabled).toBe(true); // 2 > 1,5
    expect(sellSmall[2]?.selected).toBe(true);
  });

  it("tenthChips: tắt chip 0 khi phần nguyên = 0, tắt khi vượt maxMilli, gõ 0,25 không chọn chip nào", () => {
    const zeroWhole = tenthChips(300);
    expect(zeroWhole[0]?.label).toBe("Chẵn");
    expect(zeroWhole[0]?.disabled).toBe(true); // 0,0 = 0 → tắt
    expect(zeroWhole[3]?.selected).toBe(true);

    const capped = tenthChips(4100, 4300);
    expect(capped[3]?.disabled).toBe(false); // 4,3 <= 4,3
    expect(capped[4]?.disabled).toBe(true); // 4,4 > 4,3

    const quarter = tenthChips(250);
    expect(quarter.some((c) => c.selected)).toBe(false);

    const invalidZero = tenthChips(null);
    expect(invalidZero.some((c) => c.selected)).toBe(false);
    expect(invalidZero[0]?.disabled).toBe(true);
  });

  it("buildFormCta đúng nhãn mua/bán/sửa và trạng thái Chọn số chỉ", () => {
    expect(
      buildFormCta({
        isEdit: false,
        mode: "mua",
        qtyMilli: 2100,
        availableHeldMilli: 0,
      }),
    ).toEqual({ label: "Lưu mua 2,1 chỉ", qtyValid: true });

    expect(
      buildFormCta({
        isEdit: false,
        mode: "ban",
        qtyMilli: 2300,
        availableHeldMilli: 4300,
      }),
    ).toEqual({ label: "Lưu bán 2,3 chỉ", qtyValid: true });

    expect(
      buildFormCta({
        isEdit: false,
        mode: "mua",
        qtyMilli: null,
        availableHeldMilli: 0,
      }),
    ).toEqual({ label: "Chọn số chỉ", qtyValid: false });

    expect(
      buildFormCta({
        isEdit: true,
        mode: "mua",
        qtyMilli: 1100,
        availableHeldMilli: 0,
      }),
    ).toEqual({ label: "Lưu thay đổi", qtyValid: true });
  });
});

describe("tính tổng tiền & format tiền nhập", () => {
  it("computeEntryTotal = round(qtyMilli × price / 1000) nguyên VND", () => {
    expect(computeEntryTotal(2100, 14_050_000)).toBe(29_505_000);
    expect(computeEntryTotal(500, 13_650_000)).toBe(6_825_000);
    expect(computeEntryTotal(1, 13_500_500)).toBe(13_501);
    expect(computeEntryTotal(null, 14_050_000)).toBeNull();
    expect(computeEntryTotal(1000, null)).toBeNull();
  });

  it("formatVndDigitsInput & parsePositiveVndInput", () => {
    expect(formatVndDigitsInput("14050000")).toBe("14.050.000");
    expect(parsePositiveVndInput("14.050.000")).toBe(14_050_000);
    expect(parsePositiveVndInput("0")).toBeNull();
  });

  it("không tự tính đè tổng vừa seed khi mở sửa giao dịch", () => {
    expect(
      shouldAutoComputeEntryTotal({
        totalEdited: false,
        justSeededEdit: true,
      }),
    ).toBe(false);
    expect(
      shouldAutoComputeEntryTotal({
        totalEdited: false,
        justSeededEdit: false,
      }),
    ).toBe(true);
  });
});

describe("lãi/lỗ chốt, ảnh hưởng Tăng trưởng, Tóm tắt desktop & validation", () => {
  it("previewRealizedPnl tính theo vốn bình quân và chốt hết phần còn lại", () => {
    const pnl = previewRealizedPnl(
      { heldMilli: 4000, cost: 54_300_000 },
      1000,
      13_650_000,
    );
    expect(pnl).toEqual({
      avgCostPerChi: 13_575_000,
      costShare: 13_575_000,
      realizedPnl: 75_000,
    });
  });

  it("computeGrowthImpact tính Bản cũ/Bản mới và chênh lệch khi sửa", () => {
    const edit = computeGrowthImpact({
      savingJar: { name: "Tăng trưởng", balance: 40_000_000 },
      mode: "mua",
      amount: 15_455_000,
      qtyMilli: 1100,
      originalEntry: { kind: "buy", qtyMilli: 1000, amount: 14_050_000 },
    });
    expect(edit.toBalance).toBe(38_595_000);
    expect(edit.editComparison).toEqual({
      oldText: "1 chỉ · 14.050.000",
      newText: "1,1 chỉ · 15.455.000",
    });
    expect(edit.cashFootNote).toContain("giá vốn trung bình");
  });

  it("validateInvestmentForm chặn bán quá số đang giữ và sửa làm âm giữ sau này", () => {
    const oversell = validateInvestmentForm({
      mode: "ban",
      qtyMilli: 5000,
      amount: 68_000_000,
      occurredAt: "2026-12-01T10:00:00+07:00",
      availableHeldMilli: 4000,
    });
    expect(oversell.oversell).toContain("Bán quá số đang giữ");

    const entries: InvestmentEntry[] = [
      {
        id: "e1",
        investmentId: "inv-1",
        kind: "buy",
        qtyMilli: 2000,
        amount: 26_000_000,
        occurredAt: "2026-11-01T09:00:00+07:00",
        note: null,
        updatedAt: "2026-11-01T09:00:00Z",
        deletedAt: null,
        origin: "web",
      },
      {
        id: "e2",
        investmentId: "inv-1",
        kind: "sell",
        qtyMilli: 1500,
        amount: 20_000_000,
        occurredAt: "2026-11-10T09:00:00+07:00",
        note: null,
        updatedAt: "2026-11-10T09:00:00Z",
        deletedAt: null,
        origin: "web",
      },
    ];
    expect(basePositionForForm(entries, "e2").heldMilli).toBe(2000);
    const negAfterEdit = validateInvestmentForm({
      mode: "mua",
      qtyMilli: 1000,
      amount: 13_000_000,
      occurredAt: "2026-11-01T09:00:00+07:00",
      availableHeldMilli: 2000,
      editingEntryId: "e1",
      existingEntries: entries,
    });
    expect(negAfterEdit.oversell).toContain("âm ở lần bán sau");
  });
});

describe("resolveFormTargetSeed, phím tắt desktop & lỗi server", () => {
  const sjcPnj = makePosition({
    id: "inv-sjc-pnj",
    product: "sjc",
    provider: "pnj",
    heldMilli: 2000,
  });

  it("seed từ paramProduct/paramProvider khi mở từ bảng giá", () => {
    const res = resolveFormTargetSeed({
      mode: "ban",
      paramProduct: "sjc",
      paramProvider: "btmc",
      isEdit: false,
      userPicked: false,
      alreadySeededById: false,
      alreadySeededByParams: false,
      alreadySeededSellDefault: false,
      positionsLoaded: true,
      positions: [sjcPnj],
    });
    expect(res.seed).toEqual({ product: "sjc", provider: "btmc" });
    expect(res.markSeededByParams).toBe(true);
    expect(res.markSeededSellDefault).toBe(true);
  });

  it("seed bạc từ paramAsset chọn quy cách và hãng có bán quy cách đó", () => {
    const res = resolveFormTargetSeed({
      mode: "mua",
      paramAsset: "silver",
      paramProduct: "silver_10l",
      paramProvider: "ancarat",
      isEdit: false,
      userPicked: false,
      alreadySeededById: false,
      alreadySeededByParams: false,
      alreadySeededSellDefault: false,
      positionsLoaded: true,
      positions: [],
    });
    expect(res.seed).toEqual({ product: "silver_10l", provider: "ancarat" });

    const noSpecAtProvider = resolveFormTargetSeed({
      mode: "mua",
      paramAsset: "silver",
      paramProduct: "silver_10l",
      paramProvider: "phuquy",
      isEdit: false,
      userPicked: false,
      alreadySeededById: false,
      alreadySeededByParams: false,
      alreadySeededSellDefault: false,
      positionsLoaded: true,
      positions: [],
    });
    expect(noSpecAtProvider.seed).toEqual({
      product: "silver_10l",
      provider: "phuquy",
    });
  });

  it("autofocus desktop chỉ một lần cho vàng, còn bạc theo quy cách có ô gõ", () => {
    expect(
      shouldAutofocusDesktopQty({
        asset: "gold",
        product: "ring",
        goldAlreadyFocused: false,
      }),
    ).toBe(true);
    expect(
      shouldAutofocusDesktopQty({
        asset: "gold",
        product: "sjc",
        goldAlreadyFocused: true,
      }),
    ).toBe(false);
    expect(
      shouldAutofocusDesktopQty({
        asset: "silver",
        product: "silver_1l",
        goldAlreadyFocused: true,
      }),
    ).toBe(true);
    expect(
      shouldAutofocusDesktopQty({
        asset: "silver",
        product: "silver_1kg",
        goldAlreadyFocused: true,
      }),
    ).toBe(false);
  });

  it("resolveDesktopFormKeyAction không cướp phím khi đang gõ trong ô Ghi chú", () => {
    expect(
      resolveDesktopFormKeyAction({
        key: "Enter",
        ctrlOrMetaOrAlt: false,
        repeat: false,
        inNote: true,
        inNonQtyInput: false,
        isButtonTarget: false,
        modalOpen: false,
        overlayOpen: false,
        canSubmit: true,
      }),
    ).toBe("none");

    expect(
      resolveDesktopFormKeyAction({
        key: "ArrowUp",
        ctrlOrMetaOrAlt: false,
        repeat: false,
        inNote: false,
        inNonQtyInput: false,
        isButtonTarget: false,
        modalOpen: false,
        overlayOpen: false,
        canSubmit: true,
      }),
    ).toBe("step_up");

    expect(
      resolveDesktopFormKeyAction({
        key: "Escape",
        ctrlOrMetaOrAlt: false,
        repeat: false,
        inNote: false,
        inNonQtyInput: false,
        isButtonTarget: false,
        modalOpen: false,
        overlayOpen: true,
        canSubmit: true,
      }),
    ).toBe("close_overlay");

    expect(
      resolveDesktopFormKeyAction({
        key: "ArrowDown",
        ctrlOrMetaOrAlt: false,
        repeat: false,
        inNote: false,
        inNonQtyInput: true,
        isButtonTarget: false,
        modalOpen: false,
        overlayOpen: false,
        canSubmit: true,
      }),
    ).toBe("none");
  });

  it("formatInvestmentActionError trả thông báo thân thiện khi server báo âm số giữ", () => {
    const err = new JarsError("VALIDATION", "Bán quá số đang giữ", {
      details: { entryId: "e2", heldMilli: -500 },
    });
    expect(
      formatInvestmentActionError(err, { action: "save", isEdit: true }),
    ).toContain("vượt quá số vàng đang giữ");
    expect(
      formatInvestmentActionError(err, { action: "delete", isEdit: true }),
    ).toContain("Không thể xoá lần mua này");
  });
});
