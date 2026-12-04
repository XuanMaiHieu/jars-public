import { describe, expect, it } from "vitest";
import {
  activeNavName,
  DESKTOP_NAV_ENTRIES,
  DESKTOP_NAV_ITEMS,
  MOBILE_NAV_ENTRIES,
  MOBILE_NAV_ITEMS,
  mobileActiveTabName,
  NAV_ENTRIES,
  NAV_ITEMS,
  withPendingJarDot,
} from "./nav-items";

describe("nav-items", () => {
  it("mobile có 5 mục theo thứ tự Tháng, Thống kê, Hũ, Đầu tư, Cài đặt (bỏ Danh mục)", () => {
    expect(MOBILE_NAV_ITEMS.map((i) => i.label)).toEqual([
      "Tháng",
      "Thống kê",
      "Hũ",
      "Đầu tư",
      "Cài đặt",
    ]);
    expect(NAV_ITEMS).toEqual(MOBILE_NAV_ITEMS);
    expect(MOBILE_NAV_ENTRIES).toHaveLength(5);
    expect(NAV_ENTRIES).toHaveLength(5);
    expect(MOBILE_NAV_ITEMS[3]).toMatchObject({
      name: "dau-tu",
      href: "/dau-tu",
      label: "Đầu tư",
      icon: "trending_up",
    });
  });

  it("desktop có 6 mục giữ Danh mục: Tháng, Thống kê, Hũ, Đầu tư, Danh mục, Cài đặt", () => {
    expect(DESKTOP_NAV_ITEMS.map((i) => i.label)).toEqual([
      "Tháng",
      "Thống kê",
      "Hũ",
      "Đầu tư",
      "Danh mục",
      "Cài đặt",
    ]);
    expect(DESKTOP_NAV_ENTRIES).toHaveLength(6);
  });

  it("withPendingJarDot gắn chấm báo cho Hũ khi pendingIncomeCount > 0", () => {
    expect(
      withPendingJarDot(MOBILE_NAV_ENTRIES, 0)[2]?.badgeDot,
    ).toBeUndefined();
    const withDot = withPendingJarDot(MOBILE_NAV_ENTRIES, 2);
    expect(withDot[2]).toMatchObject({
      key: "hu",
      badgeDot: true,
      badgeLabel: "2 khoản thu chưa chia",
    });
    expect(withDot[0]?.badgeDot).toBeUndefined();
  });

  it("mobileActiveTabName giữ sáng Cài đặt khi đang mở Danh mục", () => {
    expect(mobileActiveTabName("danh-muc")).toBe("cai-dat");
    expect(mobileActiveTabName("dau-tu")).toBe("dau-tu");
    expect(mobileActiveTabName("index")).toBe("index");
  });

  it("activeNavName theo pathname", () => {
    expect(activeNavName("/")).toBe("index");
    expect(activeNavName("/thong-ke")).toBe("thong-ke");
    expect(activeNavName("/hu")).toBe("hu");
    expect(activeNavName("/hu/abc")).toBe("hu");
    expect(activeNavName("/dau-tu")).toBe("dau-tu");
    expect(activeNavName("/dau-tu/abc")).toBe("dau-tu");
    expect(activeNavName("/danh-muc")).toBe("danh-muc");
    expect(activeNavName("/danh-muc/abc")).toBe("danh-muc");
    expect(activeNavName("/cai-dat")).toBe("cai-dat");
    expect(activeNavName("/khong-co")).toBe("index");
  });
});
