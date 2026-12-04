import { Button, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { useBillFormSheet } from "./use-bill-form-sheet";

type State = ReturnType<typeof useBillFormSheet>;

export function JarBillFormFooter({ state }: { state: State }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 8,
        padding: 16,
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        backgroundColor: palette.s1,
      }}
    >
      {state.isEdit ? (
        <Button
          label={state.labels.delete}
          variant="secondary"
          disabled={state.busy}
          onPress={() => state.setDeleteOpen(true)}
        />
      ) : null}
      <Button
        label={state.labels.save}
        loading={state.busy}
        onPress={state.submit}
        style={{ flex: 1 }}
      />
    </View>
  );
}
