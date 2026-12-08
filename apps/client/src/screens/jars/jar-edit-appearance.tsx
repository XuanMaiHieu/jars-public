import { JAR_COLOR_OPTIONS, spacing } from "@jars/ui";
import { dim, Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { JAR_ICONS } from "./jar-icons";

/** Bộ chọn biểu tượng và màu sắc cho form thêm/sửa hũ. */
export function JarEditAppearance({
  icon,
  color,
  onSelectIcon,
  onSelectColor,
}: {
  icon: string;
  color: string;
  onSelectIcon: (next: string) => void;
  onSelectColor: (next: string) => void;
}) {
  const { palette } = useJarsUi();

  return (
    <>
      <View style={{ gap: 8 }}>
        <UiText size={13} weight={700} color="tx2">
          Biểu tượng
        </UiText>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: spacing[2],
            maxWidth: "100%",
          }}
        >
          {JAR_ICONS.map((ic) => {
            const on = icon === ic;
            return (
              <Pressable
                key={ic}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => onSelectIcon(ic)}
                style={{
                  width: dim.touch,
                  height: dim.touch,
                  borderRadius: 12,
                  backgroundColor: palette.s1,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? palette.acc : palette.bd,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <UiIcon name={ic} size={22} color="tx" />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <UiText size={13} weight={700} color="tx2">
          Màu
        </UiText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {JAR_COLOR_OPTIONS.slice(0, 16).map((hex) => {
            const on = color === hex;
            return (
              <Pressable
                key={hex}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => onSelectColor(hex)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: hex,
                  borderWidth: on ? 3 : 0,
                  borderColor: palette.tx,
                }}
              />
            );
          })}
        </View>
      </View>
    </>
  );
}
