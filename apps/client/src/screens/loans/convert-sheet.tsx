import type { LoanConversionResult, LoanLikeTransaction } from "@jars/core";
import {
  Button,
  Input,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { userMessage } from "../../data/errors";
import {
  useConvertTransactionsToLoans,
  useUndoLoanConversion,
} from "../../data/queries";
import {
  type ConvertRow,
  candidateRows,
  convertDueNote,
  convertInput,
  convertIntro,
  convertIssue,
  convertLabel,
  vnd,
} from "./loans-logic";
import { LoanSheet } from "./loans-parts";

/** Sheet "Chuyển sang Mượn · nợ" (V2MuonNo): ô tick (mặc định tick hết), sửa tên người, hạn trả từ ghi chú. */
export function ConvertSheet({
  visible,
  candidates,
  wide,
  onClose,
}: {
  visible: boolean;
  candidates: readonly LoanLikeTransaction[];
  wide: boolean;
  onClose: () => void;
}) {
  return (
    <LoanSheet
      visible={visible}
      wide={wide}
      title="Chuyển sang Mượn · nợ"
      onClose={onClose}
    >
      {/* Dựng lại mỗi lần mở để về trạng thái "tick hết". */}
      <ConvertBody candidates={candidates} onClose={onClose} />
    </LoanSheet>
  );
}

function ConvertBody({
  candidates,
  onClose,
}: {
  candidates: readonly LoanLikeTransaction[];
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const convert = useConvertTransactionsToLoans();
  const undo = useUndoLoanConversion();
  const [rows, setRows] = useState<ConvertRow[]>(() =>
    candidateRows(candidates),
  );
  const [error, setError] = useState<string | null>(null);

  const patch = (i: number, p: Partial<ConvertRow>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const issue = convertIssue(rows);
  const dueNote = convertDueNote(rows);
  const count = rows.filter((r) => r.on).length;

  // `mutateAsync`, not `mutate(…, { onSuccess })`: per-call callbacks are
  // dropped if this body unmounts while the request is in flight (the list
  // re-renders as soon as the first loan exists); the promise still settles.
  const submit = async () => {
    if (issue || convert.isPending) return;
    setError(null);
    let result: LoanConversionResult;
    try {
      result = await convert.mutateAsync(convertInput(rows));
    } catch (e) {
      setError(userMessage(e));
      return;
    }
    onClose();
    showToast({
      message: `Đã chuyển ${count} giao dịch sang Mượn · nợ`,
      actionLabel: "Hoàn tác",
      onAction: () => {
        undo
          .mutateAsync(result)
          .catch((e: unknown) =>
            showToast({ message: userMessage(e), tone: "error" }),
          );
      },
    });
  };

  return (
    <>
      <UiText size={13} lineHeight={19} color="tx2">
        {convertIntro(rows)}
      </UiText>
      <View
        style={{
          borderRadius: 16,
          borderWidth: 1,
          borderColor: palette.bd,
          overflow: "hidden",
        }}
      >
        {rows.map((r, i) => (
          <View
            key={r.transactionId}
            style={{
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: palette.bd,
            }}
          >
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: r.on }}
              accessibilityLabel={`${r.note || r.sub}, ${vnd(r.amount)}`}
              onPress={() => patch(i, { on: !r.on })}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 10,
                paddingHorizontal: 12,
                minHeight: 52,
              }}
            >
              <UiIcon
                name={r.on ? "check_box" : "check_box_outline_blank"}
                size={22}
                color={r.on ? "acc" : "tx3"}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <UiText size={14} weight={700} numberOfLines={1}>
                  {r.note || "(không ghi chú)"}
                </UiText>
                <UiText size={12} color="tx3" numberOfLines={1}>
                  {r.sub}
                </UiText>
              </View>
              <UiText size={14} weight={700} color="exp">
                {`−${vnd(r.amount)}`}
              </UiText>
            </Pressable>
            {r.on ? (
              <View style={{ paddingHorizontal: 12, paddingBottom: 10 }}>
                <Input
                  accessibilityLabel={`Tên người, dòng ${i + 1}`}
                  placeholder="Tên người mượn"
                  value={r.person}
                  onChangeText={(person) => patch(i, { person })}
                  error={r.person.trim() === "" ? "Nhập tên người." : undefined}
                />
              </View>
            ) : null}
          </View>
        ))}
      </View>
      {dueNote ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            padding: 12,
            borderRadius: 14,
            backgroundColor: palette.s2,
          }}
        >
          <UiIcon name="event" size={18} color="warn" />
          <UiText size={13} color="tx2" style={{ flex: 1 }}>
            {dueNote}
          </UiText>
        </View>
      ) : null}
      {error ? (
        <UiText size={13} weight={700} color="err" accessibilityRole="alert">
          {error}
        </UiText>
      ) : null}
      <Button
        label={count > 0 ? convertLabel(rows) : "Chuyển"}
        fullWidth
        disabled={issue !== null}
        loading={convert.isPending}
        onPress={submit}
      />
      {issue && count > 0 ? (
        <UiText size={12} color="tx3" align="center">
          {issue}
        </UiText>
      ) : null}
    </>
  );
}
