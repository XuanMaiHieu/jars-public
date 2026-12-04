import { Pressable, type StyleProp, View, type ViewStyle } from "react-native";
import { radius, spacing, typeScale } from "../../tokens";
import type { FontFamilyProp } from "../shared/font-family";
import { useJarsUi } from "../shared/ui-context";
import { UiText } from "../shared/ui-text";
import {
  getSegmentBackground,
  getSegmentTextColor,
  type SegmentedOption,
} from "./segmented-logic";

export interface SegmentedControlProps<T extends string = string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean | undefined;
  accessibilityLabel?: string | undefined;
  fontFamily?: FontFamilyProp | undefined;
  /** Style bổ sung cho khung ngoài (thay cho `className` cũ). */
  style?: StyleProp<ViewStyle> | undefined;
}

/** Bộ chọn 2–3 lựa chọn (vd Chi / Thu), phần được chọn nổi lên trên nền surface-1. */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  disabled = false,
  accessibilityLabel,
  fontFamily,
  style,
}: SegmentedControlProps<T>) {
  const { palette } = useJarsUi({ fontFamily });
  const t = typeScale.body;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          flexDirection: "row",
          borderRadius: radius.segment,
          backgroundColor: palette.s2,
          padding: spacing[1],
          gap: spacing[1],
        },
        style,
      ]}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        const itemDisabled = disabled || Boolean(opt.disabled);

        return (
          <Pressable
            key={opt.value}
            accessibilityRole="radio"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected, disabled: itemDisabled }}
            disabled={itemDisabled}
            onPress={() => onChange(opt.value)}
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius["segment-item"],
              paddingHorizontal: spacing[3],
              minHeight: 44,
              backgroundColor: getSegmentBackground(selected, palette),
              ...(selected
                ? {
                    elevation: 1,
                    shadowOpacity: 0.18,
                    shadowRadius: 3,
                    shadowOffset: { width: 0, height: 1 },
                  }
                : null),
            }}
          >
            <UiText
              numberOfLines={1}
              size={t.size}
              lineHeight={t.lineHeight}
              weight={700}
              color={getSegmentTextColor(
                selected,
                itemDisabled,
                palette,
                opt.tone,
              )}
              fontFamily={fontFamily}
            >
              {opt.label}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}
