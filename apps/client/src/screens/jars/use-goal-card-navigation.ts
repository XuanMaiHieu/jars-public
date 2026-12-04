import { breakpoints } from "@jars/ui";
import { useRouter } from "expo-router";
import { Platform, useWindowDimensions } from "react-native";
import type { GoalCardModel } from "./goal-card-logic";

export function useGoalCardNavigation() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const openSpendForm = (jarId: string) =>
    router.push(
      wide
        ? { pathname: "/", params: { jarId } }
        : { pathname: "/giao-dich/[id]", params: { id: "new", jarId } },
    );
  const openEdit = (goal: GoalCardModel) =>
    router.push({
      pathname: "/hu/form",
      params: { screen: "muc-tieu", id: goal.id },
    });
  const openTopUp = (goal: GoalCardModel) =>
    router.push({
      pathname: "/hu/form",
      params: {
        screen: "chuyen",
        ...(goal.parentId ? { from: goal.parentId } : {}),
        to: goal.id,
        amount: String(Math.abs(goal.rawBalance)),
      },
    });
  return { openSpendForm, openEdit, openTopUp };
}
