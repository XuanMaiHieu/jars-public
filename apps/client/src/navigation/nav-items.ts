import type { NavEntry } from "@jars/ui/components";

export interface NavItem {
  /** Tên route trong thư mục `app/(tabs)`. */
  name: string;
  href: "/" | "/thong-ke" | "/hu" | "/dau-tu" | "/danh-muc" | "/cai-dat";
  label: string;
  /** Material Symbols snake_case. */
  icon: string;
}

const MONTH_ITEM: NavItem = {
  name: "index",
  href: "/",
  label: "Tháng",
  icon: "calendar_month",
};
const STATS_ITEM: NavItem = {
  name: "thong-ke",
  href: "/thong-ke",
  label: "Thống kê",
  icon: "stacked_line_chart",
};
const JARS_ITEM: NavItem = {
  name: "hu",
  href: "/hu",
  label: "Hũ",
  icon: "savings",
};
const INVEST_ITEM: NavItem = {
  name: "dau-tu",
  href: "/dau-tu",
  label: "Đầu tư",
  icon: "trending_up",
};
const CATEGORIES_ITEM: NavItem = {
  name: "danh-muc",
  href: "/danh-muc",
  label: "Danh mục",
  icon: "category",
};
const SETTINGS_ITEM: NavItem = {
  name: "cai-dat",
  href: "/cai-dat",
  label: "Cài đặt",
  icon: "settings",
};

/** Thanh tab dưới mobile: Tháng · Thống kê · Hũ · Đầu tư · Cài đặt (Danh mục vào Cài đặt). */
export const MOBILE_NAV_ITEMS: readonly NavItem[] = [
  MONTH_ITEM,
  STATS_ITEM,
  JARS_ITEM,
  INVEST_ITEM,
  SETTINGS_ITEM,
];

/** Sidebar desktop: giữ đủ 6 mục (có Danh mục). */
export const DESKTOP_NAV_ITEMS: readonly NavItem[] = [
  MONTH_ITEM,
  STATS_ITEM,
  JARS_ITEM,
  INVEST_ITEM,
  CATEGORIES_ITEM,
  SETTINGS_ITEM,
];

/** Giữ tên mặc định cho mobile tab bar / showcase. */
export const NAV_ITEMS: readonly NavItem[] = MOBILE_NAV_ITEMS;

function toEntries(items: readonly NavItem[]): readonly NavEntry[] {
  return items.map(({ name, label, icon }) => ({
    key: name,
    label,
    icon,
  }));
}

export const MOBILE_NAV_ENTRIES: readonly NavEntry[] =
  toEntries(MOBILE_NAV_ITEMS);
export const DESKTOP_NAV_ENTRIES: readonly NavEntry[] =
  toEntries(DESKTOP_NAV_ITEMS);

/** Dạng gọn cho `TabBar` (mobile). */
export const NAV_ENTRIES: readonly NavEntry[] = MOBILE_NAV_ENTRIES;

/** Gắn chấm báo cho tab Hũ khi còn khoản thu chưa chia. */
export function withPendingJarDot(
  entries: readonly NavEntry[],
  pendingIncomeCount: number,
): NavEntry[] {
  if (pendingIncomeCount <= 0) return [...entries];
  return entries.map((e) =>
    e.key === "hu"
      ? {
          ...e,
          badgeDot: true,
          badgeLabel: `${pendingIncomeCount} khoản thu chưa chia`,
        }
      : e,
  );
}

/**
 * Trên mobile, Danh mục mở từ Cài đặt nên vẫn sáng mục Cài đặt trên tab bar.
 */
export function mobileActiveTabName(routeName: string): string {
  return routeName === "danh-muc" ? "cai-dat" : routeName;
}

/** Route đang mở (theo pathname) → `name` của mục điều hướng. */
export function activeNavName(pathname: string): string {
  const hit = DESKTOP_NAV_ITEMS.find((i) =>
    i.href === "/" ? pathname === "/" : pathname.startsWith(i.href),
  );
  return hit?.name ?? DESKTOP_NAV_ITEMS[0]?.name ?? "index";
}
