import { formatVnd, type LoanDetail, nowIso, toVnIso } from "@jars/core";
import {
  CALC_FAILURE_MESSAGE,
  CalcKeypad,
  calcKeyHeight,
  formatExpression,
  Pressable,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { userMessage } from "../../data/errors";
import { useAddLoanEntry, useDeleteLoanEntry } from "../../data/queries";
import type { FieldAnchor } from "../transaction-form/calendar-logic";
import {
  DateTimeFields,
  DateTimeOverlay,
  type PickerKind,
  type ViewRef,
} from "../transaction-form/date-time-fields";
import {
  entryEffect,
  newEntryId,
  quickAmounts,
  signedVnd,
  vnd,
} from "./loans-logic";
import { LoanSheet } from "./loans-parts";
import { useCalcInput } from "./use-calc-input";

export type AmountMode = "repay" | "more";

function titleOf(loan: LoanDetail, mode: AmountMode): string {
  const lend = loan.direction === "lend";
  if (mode === "repay") {
    return lend ? `${loan.person} trả bạn` : `Bạn trả ${loan.person}`;
  }
  return lend ? `Cho ${loan.person} mượn thêm` : `Vay thêm từ ${loan.person}`;
}

/**
 * Sheet "Ghi nhận trả" / "Cho mượn thêm" (V2MuonNoChiTiet): số tiền lớn, nút nhanh
 * Một nửa / Trả hết, ngày, bàn phím tính. Lỗi từ server ("Còn nợ chỉ X") hiện nguyên văn.
 */
export function AmountSheet({
  visible,
  mode,
  loan,
  wide,
  onClose,
}: {
  visible: boolean;
  mode: AmountMode;
  loan: LoanDetail;
  wide: boolean;
  onClose: () => void;
}) {
  // Dựng lại mỗi lần mở để số, ngày và lỗi về trạng thái mới.
  if (!visible) return null;
  return <SheetBody mode={mode} loan={loan} wide={wide} onClose={onClose} />;
}

function SheetBody({
  mode,
  loan,
  wide,
  onClose,
}: {
  mode: AmountMode;
  loan: LoanDetail;
  wide: boolean;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const add = useAddLoanEntry();
  const remove = useDeleteLoanEntry();
  const { height: windowHeight } = useWindowDimensions();
  const quick = quickAmounts(loan.outstanding);
  const kind = mode === "repay" ? "repayment" : "principal";

  const [nowVn] = useState(() => toVnIso(nowIso()));
  const [at, setAt] = useState(nowVn);
  const [error, setError] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<{
    kind: PickerKind;
    anchor: FieldAnchor;
  } | null>(null);
  const [rootHeight, setRootHeight] = useState(0);
  const rootRef = useRef<ViewRef>(null);

  const initial = mode === "repay" ? String(quick.half ?? quick.all) : "0";
  const calc = useCalcInput(initial, {
    active: overlay === null,
    onEnter: () => save(),
  });
  const amount = calc.amount;
  const effect = entryEffect(loan.direction, kind, amount);

  const pick = (k: "half" | "all") => {
    const v = k === "half" ? quick.half : quick.all;
    if (v === null) return;
    calc.setExpr(String(v));
  };

  function save() {
    setError(null);
    if (calc.failure) {
      setError(CALC_FAILURE_MESSAGE[calc.failure]);
      return;
    }
    if (!(amount > 0)) {
      setError("Nhập số tiền lớn hơn 0.");
      return;
    }
    add.mutate(
      { loanId: loan.id, input: { kind, amount, occurredAt: at, note: null } },
      {
        onSuccess: (detail) => {
          const id = newEntryId(loan.entries, detail.entries);
          onClose();
          showToast({
            message:
              mode === "repay"
                ? loan.direction === "lend"
                  ? `Đã ghi ${loan.person} trả ${vnd(amount)}`
                  : `Đã ghi bạn trả ${loan.person} ${vnd(amount)}`
                : `Đã ghi thêm ${vnd(amount)}`,
            actionLabel: id ? "Hoàn tác" : undefined,
            onAction: id
              ? () =>
                  remove.mutate(id, {
                    onError: (e) =>
                      showToast({ message: userMessage(e), tone: "error" }),
                  })
              : undefined,
          });
        },
        onError: (e) => setError(userMessage(e)),
      },
    );
  }

  const left = Math.max(0, loan.outstanding - amount);
  const note =
    mode === "more"
      ? "Cộng vào gốc của khoản. Gõ số bằng bàn phím tính."
      : amount >= loan.outstanding
        ? 'Trả hết → khoản chuyển sang "Đã xong".'
        : `Sau lần này còn nợ ${vnd(left)}. Gõ số khác bằng bàn phím tính.`;
  const effectColor = effect > 0 ? "inc" : "exp";

  return (
    <LoanSheet
      visible
      wide={wide}
      title={titleOf(loan, mode)}
      onClose={onClose}
      rootRef={rootRef}
      onRootLayout={setRootHeight}
      footer={
        <CalcKeypad
          onKey={calc.pressKey}
          onEquals={calc.equals}
          onSave={save}
          equalsDisabled={!calc.hasOp || calc.failure !== null}
          saveLabel={`Lưu · Số dư ${signedVnd(effect)}`}
          saving={add.isPending}
          keyHeight={calcKeyHeight(windowHeight)}
        />
      }
      overlay={
        overlay ? (
          <DateTimeOverlay
            kind={overlay.kind}
            anchor={overlay.anchor}
            rootHeight={rootHeight}
            value={at}
            nowVnIso={nowVn}
            onChange={setAt}
            onSwitch={(k) => setOverlay((o) => (o ? { ...o, kind: k } : o))}
            onClose={() => setOverlay(null)}
          />
        ) : null
      }
    >
      <View
        accessible
        accessibilityLabel={`Số tiền ${formatVnd(amount)}`}
        style={{ alignItems: "center", gap: 2, paddingVertical: 4 }}
      >
        {calc.hasOp ? (
          <UiText size={13} color="tx3" numberOfLines={1}>
            {formatExpression(calc.expr)}
          </UiText>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
          <UiText
            size={40}
            lineHeight={48}
            weight={700}
            color={effectColor}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {amount > 0 ? signedVnd(effect) : "0"}
          </UiText>
          <UiText size={20} weight={700} color="tx3">
            ₫
          </UiText>
        </View>
        {calc.failure ? (
          <UiText size={13} weight={700} color="err">
            {CALC_FAILURE_MESSAGE[calc.failure]}
          </UiText>
        ) : null}
      </View>

      {mode === "repay" ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Số tiền nhanh"
          style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}
        >
          {quick.half !== null ? (
            <QuickChip
              label="Một nửa"
              on={amount === quick.half}
              onPress={() => pick("half")}
            />
          ) : null}
          <QuickChip
            label="Trả hết"
            on={amount === quick.all}
            onPress={() => pick("all")}
          />
        </View>
      ) : null}
      <UiText size={13} color="tx2">
        {note}
      </UiText>

      <DateTimeFields
        value={at}
        nowVnIso={nowVn}
        rootRef={rootRef}
        onOpen={(k, anchor) => setOverlay({ kind: k, anchor })}
      />
      {error ? (
        <UiText
          size={13}
          weight={700}
          color="err"
          accessibilityRole="alert"
          style={{ backgroundColor: palette.bg }}
        >
          {error}
        </UiText>
      ) : null}
    </LoanSheet>
  );
}

function QuickChip({
  label,
  on,
  onPress,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{
        height: 40,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: on ? palette.acc : palette.bd,
        backgroundColor: palette.s2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <UiText size={14} weight={700} color={on ? "acc" : "tx"}>
        {label}
      </UiText>
    </Pressable>
  );
}
