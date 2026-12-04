import { Pressable, UiText, useJarsUi } from "@jars/ui/components";

/** Chip chọn danh mục chi để gợi ý khớp khoản cố định. */
export function CategoryChoiceChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      style={{
        minHeight: 34,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: selected ? palette.acc : palette.bd,
        backgroundColor: selected ? palette.s3 : palette.s2,
        justifyContent: "center",
      }}
    >
      <UiText size={12} weight={700} color={selected ? "acc" : "tx2"}>
        {label}
      </UiText>
    </Pressable>
  );
}
