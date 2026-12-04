import type { JarDetail } from "@jars/core";
import { breakpoints } from "@jars/ui";
import { useRouter } from "expo-router";
import { Platform, useWindowDimensions } from "react-native";

/** Điều hướng tới form ghi chi, chuyển hũ, tạo mục tiêu con và sửa hũ. */
export function useJarDetailNav(d: JarDetail) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  const openSpendForm = () => {
    if (wide) {
      router.push({ pathname: "/", params: { jarId: d.id } });
    } else {
      router.push({
        pathname: "/giao-dich/[id]",
        params: { id: "new", jarId: d.id },
      });
    }
  };
  const openTransfer = () =>
    router.push({
      pathname: "/hu/form",
      params: { screen: "chuyen", from: d.id },
    });
  const openAddGoal = () =>
    router.push({
      pathname: "/hu/form",
      params: { screen: "muc-tieu", parentId: d.id },
    });
  const openEdit = () =>
    router.push({
      pathname: "/hu/form",
      params: { screen: d.kind === "goal" ? "muc-tieu" : "sua", id: d.id },
    });

  return { openSpendForm, openTransfer, openAddGoal, openEdit };
}
