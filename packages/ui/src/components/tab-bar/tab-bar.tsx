import { Pressable, View } from "react-native";
import { dim, fontSize } from "../shared/metrics";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import {
  type NavEntry,
  tabBarBottomPadding,
  tabBarHeight,
} from "./tab-bar-logic";

export interface TabBarProps {
  items: readonly NavEntry[];
  activeKey: string;
  onSelect: (key: string) => void;
  /** Inset đáy của máy (`useSafeAreaInsets().bottom`) để nhãn không chui dưới thanh điều hướng. */
  bottomInset?: number;
  accessibilityLabel?: string;
}

/**
 * Tab bar dưới của mobile: Tháng · Danh mục · Cài đặt, mục đang chọn màu accent (canvas Thang).
 * Nằm TRONG luồng layout (không absolute) nên nội dung phía trên không bao giờ nằm dưới nó.
 */
export function TabBar({
  items,
  activeKey,
  onSelect,
  bottomInset = 0,
  accessibilityLabel = "Điều hướng chính",
}: TabBarProps) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: "row",
        justifyContent: "space-around",
        alignItems: "center",
        height: tabBarHeight(bottomInset),
        paddingBottom: tabBarBottomPadding(bottomInset),
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        backgroundColor: palette.s1,
      }}
    >
      {items.map((item) => {
        const active = item.key === activeKey;
        const color = active ? "acc" : "tx3";
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={
              item.badgeDot && item.badgeLabel
                ? `${item.label}, ${item.badgeLabel}`
                : item.label
            }
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(item.key)}
            style={{
              flex: 1,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
            }}
          >
            <View style={{ position: "relative" }}>
              <UiIcon name={item.icon} size={dim.navIcon} color={color} />
              {item.badgeDot ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    top: -1,
                    right: -3,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: palette.acc,
                    borderWidth: 1.5,
                    borderColor: palette.s1,
                  }}
                />
              ) : null}
            </View>
            <UiText
              size={fontSize.nav}
              weight={700}
              color={color}
              numberOfLines={1}
            >
              {item.label}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}
