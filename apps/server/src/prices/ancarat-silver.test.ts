import { describe, expect, it } from "vitest";
import { parseAncaratSilver } from "./ancarat-silver";

const SAMPLE_HTML = `
<header>
  <b id="hupdTime">09:47</b><small>Cập nhật lần cuối</small><span id="hupdDate">09/12/2026</span>
</header>
<div class="tbl" id="tbl">
  <div class="sec">Bạc tích trữ</div>
  <a class="grp lk" href="/bac/bac-tich-tru">
    <div class="nm"><div class="nmh"><span class="ln">Bạc tích trữ 999 bản Capsule</span></div></div>
    <div class="u">1 lượng</div><div class="v num sl">1.587.000</div><div class="v num by">1.538.000</div>
    <div class="u">5 lượng</div><div class="v num sl">7.935.000</div><div class="v num by">7.690.000</div>
    <div class="u">1 kg</div><div class="v num sl">42.320.000</div><div class="v num by">41.013.000</div>
  </a>
  <a class="grp lk" href="/bac/bac-tich-tru">
    <div class="nm"><div class="nmh"><span class="ln">Bạc tích trữ 999 bản ATM</span></div></div>
    <div class="u">1 lượng</div><div class="v num sl">1.592.000</div><div class="v num by">1.543.000</div>
    <div class="u">5 kg</div><div class="v num sl">213.265.000</div><div class="v num by">205.790.000</div>
  </a>
  <a class="grp lk" href="/bac/bac-my-nghe">
    <div class="nm"><div class="nmh"><span class="ln">Bạc mỹ nghệ phiên bản giới hạn</span></div></div>
    <div class="u">1 chỉ</div><div class="v num sl">284.000</div><div class="v num by">154.000</div>
    <div class="u">1 lượng</div><div class="v num sl">1.791.000</div><div class="v num by">1.543.000</div>
  </a>
</div>
`;

describe("parseAncaratSilver", () => {
  it("chỉ lấy nhóm Bạc tích trữ 999 bản Capsule, map đúng chiều mua/bán và quy đổi sang VND/lượng", () => {
    const items = parseAncaratSilver(SAMPLE_HTML);
    expect(items).toEqual([
      {
        asset: "silver",
        provider: "ancarat",
        product: "silver_1l",
        name: "Bạc tích trữ 999 bản Capsule (1 lượng)",
        buy: 1_538_000,
        sell: 1_587_000,
        sourceTime: "2026-12-09T02:47:00.000Z",
      },
      {
        asset: "silver",
        provider: "ancarat",
        product: "silver_5l",
        name: "Bạc tích trữ 999 bản Capsule (5 lượng)",
        buy: 1_538_000,
        sell: 1_587_000,
        sourceTime: "2026-12-09T02:47:00.000Z",
      },
      {
        asset: "silver",
        provider: "ancarat",
        product: "silver_1kg",
        name: "Bạc tích trữ 999 bản Capsule (1 kg)",
        buy: 1_537_988,
        sell: 1_587_000,
        sourceTime: "2026-12-09T02:47:00.000Z",
      },
    ]);
  });

  it("bỏ qua bản ATM, bạc mỹ nghệ và các đơn vị lẻ (1 chỉ, 5 kg)", () => {
    const items = parseAncaratSilver(SAMPLE_HTML);
    expect(items.some((i) => i.sell === 1_592_000)).toBe(false);
    expect(items.some((i) => i.sell === 1_791_000)).toBe(false);
  });
});
