import { TabBar } from "@jars/ui/components";
import type { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { useJars } from "../data/queries";
import {
  MOBILE_NAV_ENTRIES,
  mobileActiveTabName,
  withPendingJarDot,
} from "./nav-items";

type TabBarRenderer = NonNullable<ComponentProps<typeof Tabs>["tabBar"]>;
type BottomTabBarProps = Parameters<TabBarRenderer>[0];

/**
 * Tab bar dưới của mobile (`<Tabs tabBar={...}>`): bọc `TabBar` của @jars/ui,
 * nối với điều hướng của expo-router và cộng inset đáy (thanh điều hướng Android).
 */
export function AppTabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const activeName = state.routes[state.index]?.name ?? "index";
  const jars = useJars();
  const items = withPendingJarDot(
    MOBILE_NAV_ENTRIES,
    jars.data?.pendingIncome ?? 0,
  );

  return (
    <TabBar
      items={items}
      activeKey={mobileActiveTabName(activeName)}
      bottomInset={insets.bottom}
      onSelect={(key) => {
        const route = state.routes.find((r) => r.name === key);
        if (route) navigateToTab(route.key);
      }}
    />
  );
}
