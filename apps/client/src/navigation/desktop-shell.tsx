import { CONTENT_MAX_WIDTH } from "@jars/ui";
import { useJarsUi } from "@jars/ui/components";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Sidebar } from "./sidebar";

/** Khung desktop giữ nguyên Sidebar trái cho các màn Stack mở từ tab (Tìm kiếm, Cảnh báo, Form…). */
export function DesktopShell({ children }: { children: ReactNode }) {
  const { palette } = useJarsUi();
  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}>
      <View
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
          maxWidth: CONTENT_MAX_WIDTH,
          alignSelf: "center",
          flexDirection: "row",
        }}
      >
        <Sidebar />
        <View style={{ flex: 1, minHeight: 0, minWidth: 0 }}>{children}</View>
      </View>
    </View>
  );
}
