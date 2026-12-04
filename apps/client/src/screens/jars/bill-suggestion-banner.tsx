import { breakpoints } from "@jars/ui";
import { useJarsUi } from "@jars/ui/components";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BillSuggestionActions } from "./bill-suggestion-actions";
import { BillSuggestionCopy } from "./bill-suggestion-copy";
import { BillSuggestionOtherList } from "./bill-suggestion-other-list";
import { billSuggestionDisplay } from "./jar-bill-mark-logic";
import type { PendingBillSuggestionRequest } from "./pending-bill-suggestion-store";
import { useBillSuggestionBanner } from "./use-bill-suggestion-banner";

/** Banner gợi ý đánh dấu khoản cố định nổi ở góc dưới sau khi lưu khoản chi. */
type BillSuggestionBannerProps = {
  request: PendingBillSuggestionRequest;
};

export function BillSuggestionBanner({ request }: BillSuggestionBannerProps) {
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const { suggestion } = request;
  const display = billSuggestionDisplay(suggestion);
  const flow = useBillSuggestionBanner(request);

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: wide ? undefined : 16,
        right: 16,
        bottom: wide ? 24 : Math.max(24, insets.bottom + 16),
        width: wide ? 380 : undefined,
        zIndex: 40,
      }}
    >
      <View
        accessibilityRole="alert"
        style={{
          padding: 14,
          borderRadius: 18,
          backgroundColor: palette.s3,
          borderWidth: 1,
          borderColor: palette.bd,
          gap: 10,
        }}
      >
        <BillSuggestionCopy request={request} display={display} flow={flow} />
        {flow.pickingOther ? (
          <BillSuggestionOtherList
            bills={[suggestion.primary, ...suggestion.others]}
            busy={flow.busy}
            onPick={(b) => void flow.mark(b)}
          />
        ) : null}
        <BillSuggestionActions
          request={request}
          display={display}
          flow={flow}
        />
      </View>
    </View>
  );
}
