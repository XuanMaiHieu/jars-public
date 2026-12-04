import { breakpoints } from "@jars/ui";
import { Platform, useWindowDimensions } from "react-native";
import { jarDetailPanelWidth } from "./jar-grid-logic";

/** Thông số bố cục responsive cho màn Hũ (desktop / mobile + độ rộng panel). */
export function useJarsLayout() {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === "web" && width >= breakpoints.desktop;
  const panelWidth = jarDetailPanelWidth(width);
  return { width, desktop, panelWidth };
}
