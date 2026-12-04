/**
 * Kích thước riêng của các component A-02, lấy đúng từ canvas
 * (Thang / ThemGiaoDich / Desktop `.dc.html`). Đơn vị px.
 * Màu/khoảng cách chung vẫn lấy từ tokens.ts.
 */
export const fontSize = {
  overline: 12,
  caption: 12,
  small: 13,
  row: 15,
  rowSub: 13,
  tile: 11,
  nav: 12,
  stat: 17,
  title: 22,
  titleDesktop: 26,
  balance: 34,
  amount: 42,
  amountSuffix: 24,
  keypad: 22,
  logo: 20,
} as const;

export const dim = {
  /** Vùng chạm tối thiểu (design: 44px). */
  touch: 44,
  keypadKey: 50,
  keypadGap: 6,
  tileHeight: 72,
  navIcon: 22,
  tabBarBase: 70,
  sidebarWidth: 240,
  navItemHeight: 44,
  logoBubble: 36,
} as const;

export const shape = {
  button: 14,
  tile: 16,
  dayCard: 18,
  summaryCard: 24,
  miniCard: 16,
  sidebar: 24,
  navItem: 12,
  syncCard: 14,
} as const;
