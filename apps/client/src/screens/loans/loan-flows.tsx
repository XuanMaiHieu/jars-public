import { type LoanDetail, nowIso, toVnIso } from "@jars/core";
import { breakpoints, SCRIM } from "@jars/ui";
import {
  Dialog,
  Input,
  Pressable,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
  useToast,
} from "@jars/ui/components";
import { useCallback, useState } from "react";
import { Modal, StyleSheet, useWindowDimensions, View } from "react-native";
import { userMessage } from "../../data/errors";
import {
  useDeleteLoan,
  useDeleteLoanEntry,
  useRestoreLoan,
  useSettleLoan,
  useUpdateLoan,
} from "../../data/queries";
import { parseDmy, toDmy } from "../jars/jar-shared";
import { AmountSheet } from "./amount-sheet";
import { newEntryId, vnd } from "./loans-logic";

type Flow = "repay" | "more" | "settle" | "edit" | "delete" | null;

/**
 * Các luồng ghi trên một khoản (Ghi nhận trả, Cho mượn thêm, Tất toán, Sửa/Đổi hạn, Xoá).
 * `nodes` phải được render trong cây của màn.
 */
export function useLoanFlows(d: LoanDetail | undefined, onDeleted: () => void) {
  const [flow, setFlow] = useState<Flow>(null);
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.desktop;
  const close = useCallback(() => setFlow(null), []);

  const nodes = d ? (
    <>
      <AmountSheet
        visible={flow === "repay" || flow === "more"}
        mode={flow === "more" ? "more" : "repay"}
        loan={d}
        wide={wide}
        onClose={close}
      />
      <SettleDialog loan={d} visible={flow === "settle"} onClose={close} />
      <EditDialog loan={d} visible={flow === "edit"} onClose={close} />
      <DeleteDialog
        loan={d}
        visible={flow === "delete"}
        onClose={close}
        onDeleted={onDeleted}
      />
    </>
  ) : null;

  return {
    open: (f: Exclude<Flow, null>) => setFlow(f),
    nodes,
  };
}

/** Hộp thoại Tất toán: Đã nhận đủ / Xoá nợ (V2MuonNoChiTiet). */
function SettleDialog({
  loan,
  visible,
  onClose,
}: {
  loan: LoanDetail;
  visible: boolean;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  useSheetEscapeDismiss(visible, onClose);
  const { showToast } = useToast();
  const settle = useSettleLoan();
  const remove = useDeleteLoanEntry();
  const lend = loan.direction === "lend";
  const left = vnd(loan.outstanding);

  const run = (mode: "paid" | "forgive") => {
    settle.mutate(
      { id: loan.id, input: { mode, occurredAt: toVnIso(nowIso()) } },
      {
        onSuccess: (detail) => {
          const id = newEntryId(loan.entries, detail.entries);
          onClose();
          showToast({
            message:
              mode === "forgive"
                ? `Đã xoá nợ ${left}`
                : lend
                  ? `Đã tất toán, nhận ${left}`
                  : `Đã tất toán, đã trả ${left}`,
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
        onError: (e) => {
          onClose();
          showToast({ message: userMessage(e), tone: "error" });
        },
      },
    );
  };

  const paidLabel = lend ? "Đã nhận đủ tiền" : "Đã trả đủ tiền";
  const paidSub = lend
    ? `Ghi 1 lần trả ${left} · Số dư +${left}`
    : `Ghi 1 lần trả ${left} · Số dư −${left}`;
  const forgiveLabel = lend ? "Xoá nợ" : "Được xoá nợ";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: "center", padding: 16 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
        />
        <View
          role="dialog"
          aria-label="Tất toán"
          style={{
            alignSelf: "center",
            width: "100%",
            maxWidth: 420,
            padding: 18,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: palette.s1,
            gap: 10,
          }}
        >
          <UiText size={18} weight={700} accessibilityRole="header">
            {`Tất toán khoản với ${loan.person}?`}
          </UiText>
          <UiText size={14} lineHeight={20} color="tx2">
            {`Còn nợ ${left}. Chọn cách đóng khoản:`}
          </UiText>
          <Pressable
            accessibilityRole="button"
            disabled={settle.isPending}
            onPress={() => run("paid")}
            style={{
              minHeight: 52,
              paddingVertical: 8,
              paddingHorizontal: 14,
              borderRadius: 14,
              justifyContent: "center",
              backgroundColor: palette.acc,
            }}
          >
            <UiText size={15} weight={700} color="accTx">
              {paidLabel}
            </UiText>
            <UiText size={12} weight={700} color="accTx">
              {paidSub}
            </UiText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={settle.isPending}
            onPress={() => run("forgive")}
            style={{
              minHeight: 52,
              paddingVertical: 8,
              paddingHorizontal: 14,
              borderRadius: 14,
              justifyContent: "center",
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: palette.s2,
            }}
          >
            <UiText size={15} weight={700}>
              {forgiveLabel}
            </UiText>
            <UiText size={12} weight={700} color="tx3">
              Không nhận tiền · Số dư không đổi
            </UiText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={{
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiText size={14} weight={700} color="tx2">
              Huỷ
            </UiText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** Sửa tên người, hạn trả, ghi chú của khoản (nút Sửa và Đổi hạn). */
function EditDialog({
  loan,
  visible,
  onClose,
}: {
  loan: LoanDetail;
  visible: boolean;
  onClose: () => void;
}) {
  // Dựng lại theo lần mở để ô nhập lấy lại giá trị hiện tại.
  if (!visible) return null;
  return <EditBody loan={loan} onClose={onClose} />;
}

function EditBody({
  loan,
  onClose,
}: {
  loan: LoanDetail;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const update = useUpdateLoan();
  const [person, setPerson] = useState(loan.person);
  const [dueText, setDueText] = useState(
    loan.dueDate ? toDmy(loan.dueDate) : "",
  );
  const [note, setNote] = useState(loan.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (person.trim() === "") return setError("Nhập tên người.");
    const due = dueText.trim() === "" ? null : parseDmy(dueText);
    if (dueText.trim() !== "" && due === null) {
      return setError("Hạn trả không hợp lệ (dd/mm/yyyy).");
    }
    setError(null);
    update.mutate(
      {
        id: loan.id,
        patch: {
          person: person.trim(),
          dueDate: due,
          note: note.trim() === "" ? null : note.trim(),
        },
      },
      {
        onSuccess: () => {
          onClose();
          showToast("Đã lưu khoản");
        },
        onError: (e) => setError(userMessage(e)),
      },
    );
  };

  return (
    <Dialog
      visible
      title="Sửa khoản"
      icon="edit"
      cancelLabel="Huỷ"
      confirmLabel="Lưu"
      loading={update.isPending}
      onCancel={onClose}
      onConfirm={save}
    >
      <View style={{ gap: 10 }}>
        <Input
          label="Người"
          value={person}
          onChangeText={setPerson}
          placeholder="Tên người"
        />
        <Input
          label="Hẹn trả (dd/mm/yyyy, để trống nếu không hẹn)"
          value={dueText}
          onChangeText={setDueText}
          placeholder="dd/mm/yyyy"
          keyboardType="numbers-and-punctuation"
        />
        <Input
          label="Ghi chú"
          value={note}
          onChangeText={setNote}
          placeholder="Ghi chú"
        />
        {error ? (
          <UiText size={13} weight={700} color="err" accessibilityRole="alert">
            {error}
          </UiText>
        ) : null}
      </View>
    </Dialog>
  );
}

/** Xoá khoản có xác nhận; Hoàn tác = `restoreLoan` (khôi phục cả các lần ghi). */
function DeleteDialog({
  loan,
  visible,
  onClose,
  onDeleted,
}: {
  loan: LoanDetail;
  visible: boolean;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const del = useDeleteLoan();
  const restore = useRestoreLoan();
  const { showToast } = useToast();

  const confirm = () => {
    const id = loan.id;
    del.mutate(id, {
      onSuccess: () => {
        onClose();
        onDeleted();
        showToast({
          message: "Đã xoá khoản",
          actionLabel: "Hoàn tác",
          onAction: () =>
            restore.mutate(id, {
              onError: (e) =>
                showToast({ message: userMessage(e), tone: "error" }),
            }),
        });
      },
      onError: (e) => {
        onClose();
        showToast({ message: userMessage(e), tone: "error" });
      },
    });
  };

  return (
    <Dialog
      visible={visible}
      variant="danger"
      title={`Xoá khoản với ${loan.person}?`}
      description={`Xoá cả ${loan.entries.length} lần ghi. Số dư được tính lại. Có thể hoàn tác ngay sau khi xoá.`}
      cancelLabel="Huỷ"
      confirmLabel="Xoá"
      loading={del.isPending}
      onCancel={onClose}
      onConfirm={confirm}
    />
  );
}
