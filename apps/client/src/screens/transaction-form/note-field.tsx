import { NOTE_MAX_LENGTH } from "@jars/core";
import { radius } from "@jars/ui";
import { UiIcon, useJarsUi } from "@jars/ui/components";
import { TextInput, View } from "react-native";

/** Ô ghi chú 2 dòng, cao 80 bằng ô danh mục (canvas V2Form). */
export function NoteField({
  value,
  onChangeText,
  hasError = false,
}: {
  value: string;
  onChangeText: (text: string) => void;
  hasError?: boolean;
}) {
  const { palette, familyFor } = useJarsUi();
  const family = familyFor(400);
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        height: 80,
        flexDirection: "row",
        gap: 8,
        padding: 12,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: hasError ? palette.err : palette.bd,
        backgroundColor: palette.s1,
      }}
    >
      <UiIcon name="edit_note" size={20} color="tx3" />
      <TextInput
        multiline
        numberOfLines={2}
        maxLength={NOTE_MAX_LENGTH}
        value={value}
        onChangeText={onChangeText}
        placeholder="Ghi chú"
        placeholderTextColor={palette.tx3}
        accessibilityLabel="Ghi chú"
        textAlignVertical="top"
        style={{
          flex: 1,
          minWidth: 0,
          padding: 0,
          color: palette.tx,
          fontSize: 16,
          lineHeight: 22,
          ...(family ? { fontFamily: family } : null),
        }}
      />
    </View>
  );
}
