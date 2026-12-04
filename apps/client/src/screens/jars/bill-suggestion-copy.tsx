import { UiIcon, UiText } from "@jars/ui/components";
import { View } from "react-native";
import {
  type billSuggestionDisplay,
  billSuggestionSavedLine,
} from "./jar-bill-mark-logic";
import type { PendingBillSuggestionRequest } from "./pending-bill-suggestion-store";
import type { useBillSuggestionBanner } from "./use-bill-suggestion-banner";

type Props = {
  request: PendingBillSuggestionRequest;
  display: ReturnType<typeof billSuggestionDisplay>;
  flow: ReturnType<typeof useBillSuggestionBanner>;
};

export function BillSuggestionCopy({ request, display, flow }: Props) {
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <UiIcon name="check_circle" size={20} color="ok" />
        <UiText size={14} weight={700} style={{ flex: 1 }}>
          {billSuggestionSavedLine(request.amount, request.jarName)}
        </UiText>
      </View>
      <UiText size={14} weight={700}>
        {flow.conflict?.prompt.question ?? display.question}
      </UiText>
      {flow.conflict?.prompt.transferNote ? (
        <UiText size={12} weight={600} color="tx3">
          {flow.conflict.prompt.transferNote}
        </UiText>
      ) : null}
    </>
  );
}
