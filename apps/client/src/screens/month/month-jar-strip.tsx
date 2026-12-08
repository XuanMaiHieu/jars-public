import {
  Pressable,
  resolveUiColor,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { useMemo } from "react";
import { View } from "react-native";
import { useJars } from "../../data/queries";
import { buildMonthJarStrip } from "./month-jar-logic";

export interface MonthJarStripProps {
  month: string;
  onPressAll: () => void;
}

/** Dải Hũ ở màn Tháng (`V2ThangHu.dc.html`), ẩn khi chưa khởi tạo hũ. */
export function MonthJarStrip({ month, onPressAll }: MonthJarStripProps) {
  const { palette } = useJarsUi();
  const jarsQuery = useJars(month);

  const model = useMemo(() => {
    if (!jarsQuery.data) return null;
    return buildMonthJarStrip(jarsQuery.data, palette.acc);
  }, [jarsQuery.data, palette.acc]);

  if (!model) return null;

  return (
    <View style={{ paddingBottom: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={model.ariaLabel}
        onPress={onPressAll}
        style={({ pressed }) => ({
          gap: 10,
          paddingTop: 12,
          paddingBottom: 12,
          paddingHorizontal: 14,
          borderRadius: 18,
          backgroundColor: pressed ? palette.s2 : palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
        })}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <UiIcon name="savings" size={18} color="tx3" />
            <UiText
              size={13}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.65}
            >
              Hũ
            </UiText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <UiText size={13} weight={700} color="acc">
              Tất cả
            </UiText>
            <UiIcon name="chevron_right" size={18} color="acc" />
          </View>
        </View>

        {model.limitSummaryLine ? (
          <UiText
            size={12}
            weight={700}
            color={model.limitSummaryOver ? "warn" : "tx3"}
          >
            {model.limitSummaryLine}
          </UiText>
        ) : null}

        {model.rows.map((r) => (
          <View
            key={r.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <View
              style={{
                width: 112,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  flexShrink: 0,
                  backgroundColor: r.color,
                }}
              />
              <UiText
                size={14}
                weight={700}
                numberOfLines={1}
                style={{ flex: 1, minWidth: 0 }}
              >
                {r.name}
              </UiText>
            </View>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                height: 6,
                borderRadius: 999,
                backgroundColor: palette.s3,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: 6,
                  width: `${r.barPct}%`,
                  borderRadius: 999,
                  backgroundColor: resolveUiColor(palette, r.barColor),
                }}
              />
            </View>
            <View
              style={{ minWidth: 84, flexShrink: 0, alignItems: "flex-end" }}
            >
              <UiText size={14} weight={700} align="right">
                {r.balanceText}
              </UiText>
              {r.limitCaption ? (
                <UiText
                  size={11}
                  weight={700}
                  color={r.limitOver ? "warn" : "tx3"}
                  align="right"
                >
                  {r.limitCaption}
                </UiText>
              ) : null}
            </View>
          </View>
        ))}

        {model.growth ? (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              paddingTop: 8,
              borderTopWidth: 1,
              borderTopColor: palette.bd,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <UiIcon
                name="potted_plant"
                size={18}
                color={model.growth.color}
              />
              <UiText size={13} weight={700} color="tx2">
                {`${model.growth.name} ${model.growth.balanceShort}`}
              </UiText>
            </View>
            {model.growth.showMonthIn ? (
              <UiText size={13} weight={700} color="inc">
                {`+${model.growth.monthInShort} tháng này`}
              </UiText>
            ) : null}
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}
