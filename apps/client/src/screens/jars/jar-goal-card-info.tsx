import { type UiColor, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { GoalCardModel } from "./goal-card-logic";
import { GoalSubCardHeader } from "./jar-goal-card-header";
import { GoalSubCardProgress } from "./jar-goal-card-progress";
import { mixHex } from "./jar-shared";

/** Phần thông tin bên trong thẻ mục tiêu con (icon, tên, tiến độ, dòng trạng thái). */
type GoalSubCardInfoProps = {
  goal: GoalCardModel;
  statusColor: UiColor;
};

export function GoalSubCardInfo({ goal, statusColor }: GoalSubCardInfoProps) {
  const { palette } = useJarsUi();
  const color = goal.color ?? palette.acc;

  return (
    <>
      <UiIcon name="subdirectory_arrow_right" size={18} color="tx3" />
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 10,
          backgroundColor: mixHex(color, palette.s3, 0.22),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiIcon name={goal.icon ?? "flag"} size={18} color={color} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <GoalSubCardHeader goal={goal} />
        <GoalSubCardProgress goal={goal} color={color} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <UiIcon name={goal.statusIcon} size={14} color={statusColor} />
          <UiText
            size={11}
            weight={700}
            color={statusColor}
            style={{ flex: 1 }}
          >
            {goal.statusLine}
          </UiText>
        </View>
      </View>
    </>
  );
}
