import type { JarView } from "@jars/core";
import {
  CategoryIcon,
  Pressable,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { resolveJarVisual, vnd } from "./jar-shared";
import { buildGoalCardModel } from "./jars-logic";

/** Danh sách mục tiêu con đang mở trong chi tiết hũ mẹ. */
export function JarChildGoalsSection({
  goals,
  onOpenGoal,
}: {
  goals: readonly JarView[];
  onOpenGoal: (id: string) => void;
}) {
  const { palette } = useJarsUi();
  if (goals.length === 0) return null;

  return (
    <View style={{ gap: 8 }}>
      {goals.map((g) => {
        const m = buildGoalCardModel(g);
        const visual = resolveJarVisual(g, palette.acc);
        return (
          <Pressable
            key={g.id}
            accessibilityRole="button"
            onPress={() => onOpenGoal(g.id)}
            style={({ pressed }) => ({
              padding: 14,
              borderRadius: 20,
              backgroundColor: pressed ? palette.s2 : palette.s1,
              borderWidth: 1,
              borderColor: palette.bd,
              gap: 8,
            })}
          >
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 10,
              }}
            >
              <CategoryIcon icon={visual.icon} color={visual.color} size="sm" />
              <View style={{ flex: 1, minWidth: 110 }}>
                <UiText size={15} weight={700} numberOfLines={1}>
                  {g.name}
                </UiText>
                <UiText size={12} color="tx3" numberOfLines={1}>
                  {g.deadline
                    ? `Hạn ${formatGoalMonth(g.deadline)}`
                    : "Mục tiêu"}
                </UiText>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <UiText size={16} weight={700}>
                  {vnd(g.balance)}
                </UiText>
                {g.target ? (
                  <UiText size={11} weight={700} color="tx3">
                    {`/ ${vnd(g.target)}`}
                  </UiText>
                ) : null}
              </View>
            </View>
            <View
              style={{
                height: 6,
                borderRadius: 999,
                backgroundColor: palette.s3,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: 6,
                  width: `${m.pct}%`,
                  borderRadius: 999,
                  backgroundColor: m.reached ? palette.ok : visual.color,
                }}
              />
            </View>
            <UiText size={12} weight={700} color="tx2">
              {m.statusLine}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}

function formatGoalMonth(ymd: string): string {
  return `${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
}
