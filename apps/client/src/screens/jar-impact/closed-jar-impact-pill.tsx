import {
  CategoryIcon,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { resolveJarVisual } from "../jars/jar-shared";
import type { JarImpactModel } from "./jar-impact-logic";

/** Pill 1 dòng gọn gàng cho giao dịch chi đang gắn vào mục tiêu đã đóng. */
export function ClosedJarImpactPill({
  chip,
  onPress,
}: {
  chip: JarImpactModel;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  const visual = resolveJarVisual(
    {
      name: chip.jarName,
      kind: "goal",
      icon: chip.jarIcon,
      color: chip.jarColor,
    },
    palette.acc,
  );

  return (
    <View style={{ alignItems: "center", maxWidth: "100%" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={chip.ariaLabel}
        accessibilityLiveRegion="polite"
        onPress={onPress}
        style={({ pressed }) => ({
          maxWidth: "100%",
          minHeight: 36,
          paddingVertical: 5,
          paddingLeft: 6,
          paddingRight: 10,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: palette.bd,
          backgroundColor: pressed ? palette.s2 : palette.s1,
          flexDirection: "row",
          alignItems: "center",
          flexWrap: "nowrap",
          gap: 6,
        })}
      >
        <View style={{ opacity: 0.72 }}>
          <CategoryIcon
            icon={visual.icon}
            color={visual.color}
            size="xs"
            style={{ width: 24, height: 24, borderRadius: 12 }}
          />
        </View>
        <UiText
          size={13}
          weight={700}
          color="tx2"
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {chip.jarName}
        </UiText>
        <View
          style={{
            paddingHorizontal: 6,
            paddingVertical: 1,
            borderRadius: 999,
            backgroundColor: palette.s3,
          }}
        >
          <UiText size={11} weight={700} color="tx3">
            đã đóng
          </UiText>
        </View>
        <UiIcon name="expand_more" size={18} color="tx3" />
      </Pressable>
    </View>
  );
}
