import { CategoryIcon, UiText } from "@jars/ui/components";
import { View } from "react-native";
import { cardJarAmountSize, type resolveJarVisual } from "./jar-shared";
import type { SpendJarCardModel } from "./jars-logic";

type Props = {
  model: SpendJarCardModel;
  desktop: boolean;
  visual: ReturnType<typeof resolveJarVisual>;
};

export function JarSpendCardHeading({ model, desktop, visual }: Props) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 12,
      }}
    >
      <CategoryIcon icon={visual.icon} color={visual.color} size="sm" />
      <View style={{ flex: 1, minWidth: 110, gap: 1 }}>
        <UiText size={16} weight={700} numberOfLines={1}>
          {model.jar.name}
        </UiText>
        <UiText size={12} weight={600} color="tx3">
          {model.monthSubline}
        </UiText>
      </View>
      {!desktop ? (
        <UiText size={cardJarAmountSize(model.balanceText, 20)} weight={700}>
          {model.balanceText}
        </UiText>
      ) : null}
    </View>
  );
}
