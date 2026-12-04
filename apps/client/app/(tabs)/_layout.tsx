import { breakpoints, CONTENT_MAX_WIDTH, colors } from "@jars/ui";
import { Tabs } from "expo-router";
import { Easing, Platform, useWindowDimensions, View } from "react-native";
import { AppTabBar } from "../../src/navigation/app-tab-bar";
import { DESKTOP_NAV_ITEMS } from "../../src/navigation/nav-items";
import { Sidebar } from "../../src/navigation/sidebar";
import { useTheme } from "../../src/theme/theme-provider";

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const { resolved } = useTheme();
  const palette = colors[resolved];
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}>
      <View
        className="flex-1 w-full flex-row self-center"
        style={[
          { minHeight: 0 },
          wide ? { maxWidth: CONTENT_MAX_WIDTH } : undefined,
        ]}
      >
        {wide ? <Sidebar /> : null}
        <View style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
          <Tabs
            // Tab bar của @jars/ui (nằm trong luồng, đã cộng inset đáy); desktop dùng Sidebar.
            tabBar={(props) => (wide ? null : <AppTabBar {...props} />)}
            screenOptions={{
              headerShown: false,
              sceneStyle: { backgroundColor: palette.bg },
              animation: "fade",
              transitionSpec: {
                animation: "timing",
                config: { duration: 160, easing: Easing.out(Easing.cubic) },
              },
            }}
          >
            {DESKTOP_NAV_ITEMS.map((item) => (
              <Tabs.Screen
                key={item.name}
                name={item.name}
                options={{ title: item.label }}
              />
            ))}
          </Tabs>
        </View>
      </View>
    </View>
  );
}
