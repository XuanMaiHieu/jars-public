import type { BillCandidateView } from "@jars/core";
import { Pressable, SkeletonBox, UiText } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillCandidateRow } from "./jar-bill-candidate-row";
import { BILL_MARK_COPY } from "./jar-bill-mark-logic";

/** Danh sách ứng viên giao dịch + skeleton khi tải + nút xem tất cả. */
type JarBillCandidateListProps = {
  isPending: boolean;
  candidates: readonly BillCandidateView[];
  billId: string;
  activeTxId: string | null;
  moreLabel: string | null;
  onPick: (txId: string) => void;
  onShowAll: () => void;
};

export function JarBillCandidateList({
  isPending,
  candidates,
  billId,
  activeTxId,
  moreLabel,
  onPick,
  onShowAll,
}: JarBillCandidateListProps) {
  if (isPending) {
    return (
      <View style={{ gap: 8 }}>
        <SkeletonBox width="100%" height={58} borderRadius={14} tone="s2" />
        <SkeletonBox width="100%" height={58} borderRadius={14} tone="s2" />
      </View>
    );
  }
  if (candidates.length === 0) {
    return (
      <UiText size={13} color="tx3">
        {BILL_MARK_COPY.emptyCandidates}
      </UiText>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {candidates.map((cand) => (
        <JarBillCandidateRow
          key={cand.transactionId}
          candidate={cand}
          billId={billId}
          selected={activeTxId === cand.transactionId}
          onPress={() => onPick(cand.transactionId)}
        />
      ))}
      {moreLabel ? (
        <Pressable accessibilityRole="button" onPress={onShowAll}>
          <UiText size={13} weight={700} color="acc">
            {moreLabel}
          </UiText>
        </Pressable>
      ) : null}
    </View>
  );
}
