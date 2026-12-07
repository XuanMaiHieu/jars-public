import type { JarView } from "@jars/core";
import { radius, spacing } from "@jars/ui";
import {
  CategoryIcon,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { formatClosedGoalRowMeta } from "./closed-goals-section-logic";
import { resolveJarVisual } from "./jar-shared";

interface ClosedGoalsSectionProps {
  goals: readonly JarView[];
  selectedId?: string | null;
  parentNamesById?: ReadonlyMap<string, string>;
  onSelect: (jarId: string) => void;
}

/** Danh sách mục tiêu đã đóng gọn gàng (mặc định thu gọn, hairline, `V2MucTieuDaDong`). */
export function ClosedGoalsSection({
  goals,
  selectedId,
  parentNamesById,
  onSelect,
}: ClosedGoalsSectionProps) {
  const { palette } = useJarsUi();
  const [expanded, setExpanded] = useState(false);

  if (goals.length === 0) return null;

  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        paddingTop: spacing[2],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((prev) => !prev)}
        style={({ pressed }) => ({
          minHeight: 40,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[2],
          paddingVertical: spacing[1],
          paddingHorizontal: spacing[1],
          borderRadius: radius.md,
          backgroundColor: pressed ? palette.s2 : "transparent",
        })}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing[2],
            flex: 1,
          }}
        >
          <UiIcon name="archive" size={18} color="tx3" />
          <UiText size={13} weight={700} color="tx2">
            {`Mục tiêu đã đóng (${goals.length})`}
          </UiText>
        </View>
        <UiIcon
          name={expanded ? "expand_less" : "expand_more"}
          size={20}
          color="tx3"
        />
      </Pressable>

      {expanded ? (
        <View>
          {goals.map((g) => {
            const visual = resolveJarVisual(g, palette.acc);
            const parentName = g.parentId
              ? parentNamesById?.get(g.parentId)
              : undefined;
            const active = selectedId === g.id;
            return (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityLabel={`${g.name}, đã đóng`}
                onPress={() => onSelect(g.id)}
                style={({ pressed }) => ({
                  minHeight: 52,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[3],
                  paddingVertical: spacing[2],
                  paddingHorizontal: spacing[2],
                  borderTopWidth: 1,
                  borderTopColor: palette.bd,
                  borderRadius: active ? radius.md : 0,
                  backgroundColor: active
                    ? palette.s2
                    : pressed
                      ? palette.s2
                      : "transparent",
                })}
              >
                <View style={{ opacity: 0.72 }}>
                  <CategoryIcon
                    icon={visual.icon}
                    color={visual.color}
                    size="xs"
                    style={{ width: 32, height: 32, borderRadius: 10 }}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <UiText size={14} weight={700} numberOfLines={1}>
                    {g.name}
                  </UiText>
                  <UiText size={12} color="tx3" numberOfLines={1}>
                    {formatClosedGoalRowMeta(g, parentName)}
                  </UiText>
                </View>
                <UiText size={11} weight={700} color="tx3">
                  Đã đóng
                </UiText>
                <UiIcon name="chevron_right" size={18} color="tx3" />
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
