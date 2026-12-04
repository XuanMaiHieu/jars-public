import { colors, spacing, typeScale } from "@jars/ui";
import { JarsLogo, UiText } from "@jars/ui/components";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, View } from "react-native";
import { IS_DEV_BUILD } from "../brand/app-env";
import { useFont } from "../fonts/font-provider";
import { useTheme } from "../theme/theme-provider";

const MESSAGE_DELAY_MS = 250;

/** Màn khởi động đồng nhất theo theme: logo Jars thở nhẹ, hiện chữ sau 250ms nếu cần chờ. */
export function AppBootView({ message }: { message?: string | undefined }) {
  const { resolved } = useTheme();
  const font = useFont();
  const palette = colors[resolved];
  const pulse = useRef(new Animated.Value(0.85)).current;
  const [showMessage, setShowMessage] = useState(false);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulse]);

  useEffect(() => {
    if (!message) {
      setShowMessage(false);
      return;
    }
    const timer = setTimeout(() => setShowMessage(true), MESSAGE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={message ?? "Đang khởi động"}
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: palette.bg,
        padding: spacing[6],
        gap: spacing[4],
      }}
    >
      <Animated.View style={{ opacity: pulse }}>
        <JarsLogo size={56} ribbon={IS_DEV_BUILD ? "dev" : undefined} />
      </Animated.View>
      <View style={{ minHeight: 20, justifyContent: "center" }}>
        {showMessage && message ? (
          <UiText
            size={typeScale.label.size}
            weight={600}
            color="tx3"
            theme={resolved}
            fontFamily={font.ready ? font.familyFor : undefined}
          >
            {message}
          </UiText>
        ) : null}
      </View>
    </View>
  );
}
