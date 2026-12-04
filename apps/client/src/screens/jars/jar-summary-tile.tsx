import { type UiColor, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";

/** Ô hiển thị một chỉ số tóm tắt dùng chung trong thẻ hũ và mục tiêu. */
export function JarSummaryTile({
  label,
  value,
  tone = "tx",
  compact = false,
}: {
  label: string;
  value: string;
  tone?: UiColor | undefined;
  compact?: boolean | undefined;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flex: 1,
        padding: 10,
        borderRadius: 14,
        backgroundColor: palette.s2,
        gap: compact ? 2 : 0,
      }}
    >
      <UiText
        size={compact ? 11 : 12}
        weight={700}
        color="tx3"
        numberOfLines={compact ? 1 : undefined}
      >
        {label}
      </UiText>
      <UiText size={compact ? 15 : 16} weight={700} color={tone}>
        {value}
      </UiText>
    </View>
  );
}
