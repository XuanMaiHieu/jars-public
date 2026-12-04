import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";

/** Nút hành động dạng pill trong thẻ tóm tắt chi tiết mục tiêu. */
export function GoalActionPill({
  icon,
  label,
  onPress,
  flex = false,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  flex?: boolean | undefined;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        ...(flex ? { flex: 1 } : null),
        minHeight: 46,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: pressed ? palette.s3 : palette.s2,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
      })}
    >
      <UiIcon name={icon} size={18} color="acc" />
      <UiText size={13} weight={700}>
        {label}
      </UiText>
    </Pressable>
  );
}
