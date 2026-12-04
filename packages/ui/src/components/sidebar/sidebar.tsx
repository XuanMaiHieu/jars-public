import { View } from "react-native";
import type { LogoRibbon } from "../../brand";
import { JarsLogo } from "../jars-logo/jars-logo";
import { dim, fontSize, shape } from "../shared/metrics";
import { Pressable } from "../shared/pressable";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import type { SyncStatus } from "../summary-card/summary-logic";
import { SyncStatusBadge } from "../sync-status-badge/sync-status-badge";
import type { NavEntry } from "../tab-bar/tab-bar-logic";

export interface SidebarSyncInfo {
  status: SyncStatus;
  /** Nhãn trạng thái, vd "Đã đồng bộ". */
  label: string;
  /** Dòng phụ, vd "08:57 · Google Sheet". */
  detail?: string | undefined;
}

export interface SidebarProps {
  items: readonly NavEntry[];
  activeKey: string;
  onSelect: (key: string) => void;
  appName?: string;
  /** Thẻ trạng thái đồng bộ ở đáy; bỏ qua = không hiện. */
  sync?: SidebarSyncInfo | undefined;
  width?: number;
  /** `dev` = logo có dải chéo "DEV" (bản dev). */
  logoRibbon?: LogoRibbon | undefined;
}

/** Sidebar desktop (≥ 1024): logo, điều hướng, thẻ trạng thái đồng bộ (canvas Desktop). */
export function Sidebar({
  items,
  activeKey,
  onSelect,
  appName = "Jars",
  sync,
  width = dim.sidebarWidth,
  logoRibbon,
}: SidebarProps) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        width,
        // Đặt trong cột (flex-direction: column) thì thẻ giãn hết chiều cao, thẻ sync dính đáy.
        flexGrow: 1,
        paddingVertical: 20,
        paddingHorizontal: 14,
        gap: 6,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        borderRadius: shape.sidebar,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 8,
          paddingBottom: 20,
        }}
      >
        <JarsLogo size={dim.logoBubble} ribbon={logoRibbon} />
        <UiText size={fontSize.logo} weight={700}>
          {appName}
        </UiText>
      </View>

      <View accessibilityRole="menu" style={{ gap: 4 }}>
        {items.map((item) => {
          const active = item.key === activeKey;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="link"
              accessibilityLabel={
                item.badgeDot && item.badgeLabel
                  ? `${item.label}, ${item.badgeLabel}`
                  : item.label
              }
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(item.key)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                height: dim.navItemHeight,
                paddingHorizontal: 12,
                borderRadius: shape.navItem,
                backgroundColor: active || pressed ? palette.s2 : "transparent",
              })}
            >
              <UiIcon
                name={item.icon}
                size={dim.navIcon}
                color={active ? "acc" : "tx2"}
              />
              <UiText
                size={fontSize.rowSub + 2}
                weight={700}
                color={active ? "tx" : "tx2"}
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {item.label}
              </UiText>
              {item.badgeDot ? (
                <View
                  pointerEvents="none"
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: palette.acc,
                  }}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {sync ? (
        <View style={{ marginTop: "auto" }}>
          <SyncStatusBadge
            variant="card"
            status={sync.status}
            label={sync.label}
            detail={sync.detail}
          />
        </View>
      ) : null}
    </View>
  );
}
