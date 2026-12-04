import { BillSuggestionBanner } from "./bill-suggestion-banner";
import { usePendingBillSuggestion } from "./pending-bill-suggestion-store";

/** Hộp gợi ý đánh dấu khoản cố định sau khi lưu một khoản chi (`V2HuKhoanSheet`). */
export function BillSuggestionHost() {
  const request = usePendingBillSuggestion();
  if (!request) return null;
  return (
    <BillSuggestionBanner
      key={request.suggestion.transactionId}
      request={request}
    />
  );
}
