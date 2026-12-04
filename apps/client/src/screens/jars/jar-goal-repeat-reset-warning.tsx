import { UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";

export function JarGoalRepeatResetWarning({ message }: { message: string }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        padding: 12,
        borderRadius: 14,
        backgroundColor: palette.s3,
        flexDirection: "row",
        gap: 8,
        alignItems: "flex-start",
      }}
    >
      <UiIcon name="warning" size={18} color="warn" />
      <UiText size={13} weight={700} color="warn" style={{ flex: 1 }}>
        {message}
      </UiText>
    </View>
  );
}
