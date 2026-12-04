import { Pressable, UiText, useJarsUi } from "@jars/ui/components";

/** Nút pill nhỏ trong khối kỳ quá hạn và danh sách các kỳ mục tiêu. */
export function GoalCycleSmallPill({
  label,
  accent = false,
  onPress,
}: {
  label: string;
  accent?: boolean | undefined;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignSelf: "flex-start",
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: palette.s3,
        justifyContent: "center",
      }}
    >
      <UiText size={12} weight={700} color={accent ? "acc" : "tx2"}>
        {label}
      </UiText>
    </Pressable>
  );
}
