import "../src/polyfills"; // FIRST: crypto.getRandomValues before core loads (ADR 15)
import "../src/sync/register-background"; // native: defines the background sync task (S-05)
import "../global.css";
import { colors, themeCssVars } from "@jars/ui";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { vars } from "nativewind";
import { useEffect } from "react";
import { Platform, View } from "react-native";
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from "react-native-safe-area-context";
import { useDevWebBranding } from "../src/brand/use-dev-web-branding";
import { DataProvider } from "../src/data/data-provider";
import { FontProvider, useFont } from "../src/fonts/font-provider";
import { BillSuggestionHost } from "../src/screens/jars/bill-suggestion-host";
import { ThemeProvider, useTheme } from "../src/theme/theme-provider";
import { AppBootView } from "../src/ui/app-boot";
import { UiBridge } from "../src/ui/ui-bridge";

function ThemedRoot() {
  const { resolved } = useTheme();
  const font = useFont();
  const palette = colors[resolved];
  useDevWebBranding();
  // Nền của trang web (vùng ngoài khung app / overscroll) theo theme.
  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.documentElement.style.backgroundColor = palette.bg;
      document.body.style.backgroundColor = palette.bg;
    }
  }, [palette.bg]);

  if (!font.ready) {
    return <AppBootView key="boot" />;
  }

  return (
    <View
      key="root"
      // Nền đặt thẳng từ token (không chỉ qua className/vars) để native luôn đúng #0D1015.
      style={[
        { flex: 1, backgroundColor: palette.bg },
        vars(themeCssVars(resolved)),
      ]}
      className="bg-bg"
    >
      {/* Android edge-to-edge: thanh hệ thống trong suốt, nền app hiện xuyên qua → khớp theme.
          `style` chỉ chọn màu biểu tượng (sáng trên nền tối, tối trên nền sáng). */}
      <StatusBar style={resolved === "dark" ? "light" : "dark"} />
      <UiBridge>
        <DataProvider>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: palette.bg },
              headerStyle: { backgroundColor: palette.s1 },
              headerTintColor: palette.tx,
              headerTitleStyle: { fontFamily: font.familyFor(700) },
            }}
          >
            <Stack.Screen
              name="(tabs)"
              options={{ headerShown: false, animation: "fade" }}
            />
            <Stack.Screen
              name="tim-kiem"
              options={{ headerShown: false, animation: "fade_from_bottom" }}
            />
            <Stack.Screen
              name="giao-dich/[id]"
              options={{
                headerShown: false,
                presentation: "modal",
                animation: "slide_from_bottom",
              }}
            />
            <Stack.Screen
              name="hu/[id]"
              options={{ headerShown: false, animation: "ios_from_right" }}
            />
            <Stack.Screen
              name="hu/muon-no/[id]"
              options={{ headerShown: false, animation: "ios_from_right" }}
            />
            <Stack.Screen
              name="hu/canh-bao"
              options={{ headerShown: false, animation: "ios_from_right" }}
            />
            <Stack.Screen
              name="hu/form"
              options={{
                headerShown: false,
                presentation: "modal",
                animation: "slide_from_bottom",
              }}
            />
            <Stack.Screen
              name="hu/muon-no/them"
              options={{
                headerShown: false,
                presentation: "modal",
                animation: "slide_from_bottom",
              }}
            />
            <Stack.Screen
              name="danh-muc/[id]"
              options={{ headerShown: false, animation: "ios_from_right" }}
            />
            <Stack.Screen
              name="dau-tu/[id]"
              options={{ headerShown: false, animation: "ios_from_right" }}
            />
            <Stack.Screen
              name="dau-tu/ghi"
              options={{
                headerShown: false,
                presentation: "modal",
                animation: "slide_from_bottom",
              }}
            />
            <Stack.Screen
              name="dev/components"
              options={{ headerShown: false, animation: "fade" }}
            />
          </Stack>
          <BillSuggestionHost />
        </DataProvider>
      </UiBridge>
    </View>
  );
}

export default function RootLayout() {
  return (
    // D-A1: cấp inset vùng an toàn cho cả cây (thanh trạng thái / thanh điều hướng Android).
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <FontProvider>
          <ThemedRoot />
        </FontProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
