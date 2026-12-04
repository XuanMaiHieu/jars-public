import type { JarBillItemView } from "@jars/core";
import { UiText } from "@jars/ui/components";
import { View } from "react-native";
import { JarBillCandidateList } from "./jar-bill-candidate-list";
import { JarBillMarkFooter } from "./jar-bill-mark-footer";
import { billCandidateHint } from "./jar-bill-mark-logic";
import { JarBillMarkMonthTabs } from "./jar-bill-mark-month-tabs";
import { JarBillTransferPrompt } from "./jar-bill-transfer-prompt";
import { useBillMarkBody } from "./use-bill-mark-body";

/** Nội dung chọn tháng + ứng viên đánh dấu đã chi (dùng chung sheet mobile & khung desktop). */
export function JarBillMarkBody({
  item,
  jarName,
  currentMonth,
  initialMonth,
  onDone,
}: {
  item: JarBillItemView;
  jarName: string;
  currentMonth: string;
  initialMonth?: string | undefined;
  onDone: () => void;
}) {
  const flow = useBillMarkBody({ item, currentMonth, initialMonth, onDone });

  return (
    <View style={{ gap: 12 }}>
      <JarBillMarkMonthTabs
        months={flow.months}
        selectedMonth={flow.selectedMonth}
        onSelect={flow.selectMonth}
      />
      <UiText size={12} weight={700} color="tx3">
        {billCandidateHint(jarName, currentMonth, flow.selectedMonth)}
      </UiText>
      <JarBillCandidateList
        isPending={flow.isPending}
        candidates={flow.visible}
        billId={item.bill.id}
        activeTxId={flow.activeCandidate?.transactionId ?? null}
        moreLabel={flow.moreLabel}
        onPick={flow.pickCandidate}
        onShowAll={flow.showAllCandidates}
      />
      <JarBillTransferPrompt
        question={flow.choice?.question}
        transferNote={flow.choice?.transferNote}
      />
      <JarBillMarkFooter
        canSkip={flow.canSkip}
        skipPending={flow.skipPending}
        marking={flow.marking}
        hasCandidate={flow.activeCandidate !== null}
        buttonLabel={flow.choice?.buttonLabel}
        onSkip={flow.skipMonth}
        onSubmit={() => void flow.submitMark()}
      />
    </View>
  );
}
