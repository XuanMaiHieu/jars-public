import { Button, Pressable, UiText } from "@jars/ui/components";
import { View } from "react-native";
import type { billSuggestionDisplay } from "./jar-bill-mark-logic";
import {
  dismissBillSuggestion,
  type PendingBillSuggestionRequest,
} from "./pending-bill-suggestion-store";
import type { useBillSuggestionBanner } from "./use-bill-suggestion-banner";

type Props = {
  request: PendingBillSuggestionRequest;
  display: ReturnType<typeof billSuggestionDisplay>;
  flow: ReturnType<typeof useBillSuggestionBanner>;
};

export function BillSuggestionActions({ request, display, flow }: Props) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Button
        label={flow.conflict?.prompt.buttonLabel ?? display.action}
        loading={flow.busy}
        onPress={() =>
          void flow.mark(
            flow.conflict ? flow.conflict.bill : request.suggestion.primary,
            flow.conflict?.conflictCandidate,
          )
        }
      />
      {!flow.conflict && display.otherAction ? (
        <Button
          label={display.otherAction}
          variant="secondary"
          disabled={flow.busy}
          onPress={flow.togglePickingOther}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={display.dismissAction}
        onPress={dismissBillSuggestion}
        style={{
          marginLeft: "auto",
          paddingHorizontal: 10,
          minHeight: 40,
          justifyContent: "center",
        }}
      >
        <UiText size={13} weight={700} color="tx3">
          {display.dismissAction}
        </UiText>
      </Pressable>
    </View>
  );
}
