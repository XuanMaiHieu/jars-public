import { describe, expect, it } from "vitest";
import { parsePhuQuySilver } from "./phuquy-silver";

const SAMPLE_HTML = `
<div class="update-info">
  <div class="time" id="last-update-time">09:12</div>
  <div class="date" id="last-update-date">09/12/2026</div>
</div>
<table class="silver-price-table">
  <tbody>
    <tr>
      <td class="silver-product-name">BẠC MIẾNG PHÚ QUÝ 999 1 LƯỢNG</td>
      <td class="silver-unit silver-unit-two-lines"><span class="silver-unit-prefix">VNĐ/</span><span class="silver-unit-suffix">LƯỢNG</span></td>
      <td class="silver-price silver-buy-price">1,552,000</td>
      <td class="silver-price silver-sell-price">1,600,000</td>
    </tr>
    <tr>
      <td class="silver-product-name">BẠC THỎI PHÚ QUÝ 999 10 LƯỢNG, 5 LƯỢNG</td>
      <td class="silver-unit silver-unit-two-lines"><span class="silver-unit-prefix">VNĐ/</span><span class="silver-unit-suffix">LƯỢNG</span></td>
      <td class="silver-price silver-buy-price">1,552,000</td>
      <td class="silver-price silver-sell-price">1,600,000</td>
    </tr>
    <tr>
      <td class="silver-product-name">ĐỒNG BẠC MỸ NGHỆ PHÚ QUÝ 999</td>
      <td class="silver-unit silver-unit-two-lines"><span class="silver-unit-prefix">VNĐ/</span><span class="silver-unit-suffix">LƯỢNG</span></td>
      <td class="silver-price silver-buy-price">1,552,000</td>
      <td class="silver-price silver-sell-price">1,826,000</td>
    </tr>
    <tr>
      <td class="silver-product-name">BẠC THỎI PHÚ QUÝ 999 1KILO</td>
      <td class="silver-unit "><span class="silver-unit-single-line">VNĐ/KG</span></td>
      <td class="silver-price silver-buy-price">41,386,563</td>
      <td class="silver-price silver-sell-price">42,666,560</td>
    </tr>
    <tr class="silver-price-group-row">
      <th colspan="4">BẠC THƯƠNG HIỆU KHÁC</th>
    </tr>
    <tr>
      <td class="silver-product-name">BẠC 999 (MIẾNG - THANH - THỎI)</td>
      <td class="silver-unit">VNĐ/LƯỢNG</td>
      <td class="silver-price silver-buy-price">1,348,950</td>
      <td class="silver-price silver-sell-price">_</td>
    </tr>
  </tbody>
</table>
`;

describe("parsePhuQuySilver", () => {
  it("đọc đủ 1 lượng, 5 lượng, 10 lượng, 1kg và quy 1kg sang VND/lượng", () => {
    const items = parsePhuQuySilver(SAMPLE_HTML);
    expect(items).toEqual([
      {
        asset: "silver",
        provider: "phuquy",
        product: "silver_1l",
        name: "BẠC MIẾNG PHÚ QUÝ 999 1 LƯỢNG",
        buy: 1_552_000,
        sell: 1_600_000,
        sourceTime: "2026-12-09T02:12:00.000Z",
      },
      {
        asset: "silver",
        provider: "phuquy",
        product: "silver_5l",
        name: "BẠC THỎI PHÚ QUÝ 999 10 LƯỢNG, 5 LƯỢNG",
        buy: 1_552_000,
        sell: 1_600_000,
        sourceTime: "2026-12-09T02:12:00.000Z",
      },
      {
        asset: "silver",
        provider: "phuquy",
        product: "silver_10l",
        name: "BẠC THỎI PHÚ QUÝ 999 10 LƯỢNG, 5 LƯỢNG",
        buy: 1_552_000,
        sell: 1_600_000,
        sourceTime: "2026-12-09T02:12:00.000Z",
      },
      {
        asset: "silver",
        provider: "phuquy",
        product: "silver_1kg",
        name: "BẠC THỎI PHÚ QUÝ 999 1KILO",
        buy: 1_551_996,
        sell: 1_599_996,
        sourceTime: "2026-12-09T02:12:00.000Z",
      },
    ]);
  });

  it("bỏ qua bạc mỹ nghệ và dừng trước mục bạc thương hiệu khác", () => {
    const items = parsePhuQuySilver(SAMPLE_HTML);
    expect(items.some((i) => i.name.includes("MỸ NGHỆ"))).toBe(false);
    expect(items.some((i) => i.buy === 1_348_950)).toBe(false);
  });
});
