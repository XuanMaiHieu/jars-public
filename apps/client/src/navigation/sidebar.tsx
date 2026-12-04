import { Sidebar as UiSidebar } from "@jars/ui/components";
import { usePathname, useRouter } from "expo-router";
import { View } from "react-native";
import { IS_DEV_BUILD } from "../brand/app-env";
import { useJars } from "../data/queries";
import { useSyncStatus } from "../sync/use-sync-status";
import {
  activeNavName,
  DESKTOP_NAV_ENTRIES,
  DESKTOP_NAV_ITEMS,
  withPendingJarDot,
} from "./nav-items";

/** Sidebar trái cho web rộng (≥ 1024px), dựng bằng component của @jars/ui. */
export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { badge } = useSyncStatus();
  const jars = useJars();
  const items = withPendingJarDot(
    DESKTOP_NAV_ENTRIES,
    jars.data?.pendingIncome ?? 0,
  );

  return (
    // Cột sidebar cao hết khung; thẻ bên trong giãn theo chiều dọc (marginTop:auto của thẻ sync).
    <View style={{ padding: 16, paddingRight: 0 }}>
      <UiSidebar
        items={items}
        activeKey={activeNavName(pathname)}
        onSelect={(key) => {
          const target = DESKTOP_NAV_ITEMS.find((i) => i.name === key);
          if (target) router.navigate(target.href);
        }}
        logoRibbon={IS_DEV_BUILD ? "dev" : undefined}
        sync={{
          status: badge.status,
          label: badge.label,
          detail: badge.detail,
        }}
      />
    </View>
  );
}
