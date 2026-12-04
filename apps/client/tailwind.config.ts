import type { Config } from "tailwindcss";
// Import tương đối: tailwind.config chạy trong Node (jiti), nguồn token là TS của @jars/ui.
import {
  breakpoints,
  radius,
  spacing,
  tailwindColorMap,
} from "../../packages/ui/src/tokens";

const toPx = (scale: Record<string, number>) =>
  Object.fromEntries(Object.entries(scale).map(([k, v]) => [k, `${v}px`]));

const config: Config = {
  // `@jars/ui` tô màu bằng style + palette từ context (ADR 16), không cần Tailwind quét.
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  // Theme do ThemeProvider + CSS variables quản lý, không dùng biến thể `dark:`.
  // "class" (thay vì mặc định "media") tránh lỗi NativeWind web: MutationObserver
  // trên <head> gọi colorScheme.set() và ném lỗi mỗi khi expo-font thêm <style>.
  darkMode: "class",
  presets: [require("nativewind/preset")],
  theme: {
    screens: {
      md: `${breakpoints.tablet}px`,
      lg: `${breakpoints.desktop}px`,
      xl: `${breakpoints.wide}px`,
    },
    // Màu = CSS variables, giá trị theo theme do ThemeProvider đặt (`vars()`).
    colors: { transparent: "transparent", ...tailwindColorMap() },
    spacing: toPx(spacing),
    borderRadius: { none: "0px", ...toPx(radius) },
    extend: {},
  },
  plugins: [],
};

export default config;
