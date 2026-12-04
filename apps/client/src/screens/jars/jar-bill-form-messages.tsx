import { UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";

type Props = { amountWarning: string | null; error: string | null };

export function JarBillFormMessages({ amountWarning, error }: Props) {
  const { palette } = useJarsUi();
  return (
    <>
      {amountWarning ? (
        <View
          style={{
            padding: 12,
            borderRadius: 12,
            backgroundColor: palette.s3,
            flexDirection: "row",
            gap: 8,
            alignItems: "flex-start",
          }}
        >
          <UiIcon name="info" size={18} color="warn" />
          <UiText size={13} weight={700} color="warn" style={{ flex: 1 }}>
            {amountWarning}
          </UiText>
        </View>
      ) : null}
      {error ? (
        <UiText size={13} weight={700} color="err" accessibilityRole="alert">
          {error}
        </UiText>
      ) : null}
    </>
  );
}
