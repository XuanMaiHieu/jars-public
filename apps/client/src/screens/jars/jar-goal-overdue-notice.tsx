import { UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { mixHex } from "./jar-shared";

/** Cảnh báo riêng cho mục tiêu còn thiếu khi hạn đã đến hoặc đã qua. */
export function OverdueGoalNotice({ message }: { message: string }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        padding: 14,
        borderRadius: 18,
        backgroundColor: mixHex(palette.warn, palette.s2, 0.08),
        borderWidth: 1,
        borderColor: palette.warn,
      }}
    >
      <UiText size={13} weight={700} color="warn">
        {message}
      </UiText>
    </View>
  );
}
