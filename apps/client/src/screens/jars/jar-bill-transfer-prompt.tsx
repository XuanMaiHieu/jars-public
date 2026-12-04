import { UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";

/** Hộp hỏi xác nhận khi giao dịch đang gắn cho khoản cố định khác. */
export function JarBillTransferPrompt({
  question,
  transferNote,
}: {
  question: string | null | undefined;
  transferNote: string | null | undefined;
}) {
  const { palette } = useJarsUi();
  if (!question) return null;

  return (
    <View
      style={{
        padding: 12,
        borderRadius: 14,
        backgroundColor: palette.s3,
        gap: 4,
      }}
    >
      <UiText size={14} weight={700}>
        {question}
      </UiText>
      {transferNote ? (
        <UiText size={12} weight={600} color="tx3">
          {transferNote}
        </UiText>
      ) : null}
    </View>
  );
}
