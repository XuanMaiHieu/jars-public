import {
  type CheckpointListItem,
  formatVnd,
  nowIso,
  toVnIso,
} from "@jars/core";
import { radius, SCRIM } from "@jars/ui";
import {
  applyCalcKey,
  CALC_FAILURE_MESSAGE,
  type CalcKey,
  CalcKeypad,
  calcKeyFromKeyboard,
  calcKeyHeight,
  Dialog,
  evaluateExpression,
  formatExpression,
  hasOperator,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
  useToast,
} from "@jars/ui/components";
import { useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { userMessage } from "../../data/errors";
import {
  useBalance,
  useCheckpoints,
  useCreateCheckpoint,
  useDeleteCheckpoint,
  useUpdateCheckpoint,
} from "../../data/queries";
import type { FieldAnchor } from "../transaction-form/calendar-logic";
import {
  DateTimeFields,
  DateTimeOverlay,
  type PickerKind,
  type ViewRef,
} from "../transaction-form/date-time-fields";
import {
  appBalanceOfCheckpoint,
  clampAt,
  defaultExpression,
  diffInfo,
  previousCheckpointText,
  resolveAmount,
} from "./balance-logic";

export interface BalanceSheetProps {
  visible: boolean;
  /** null = chốt mới; có giá trị = sửa/xoá lần chốt đó. */
  editing: CheckpointListItem | null;
  /** Desktop: hộp thoại giữa màn thay vì bottom sheet. */
  wide?: boolean;
  onClose: () => void;
}

/**
 * Sheet "Chốt số dư" (canvas V2GocSheet). Mobile: bottom sheet; desktop: hộp thoại
 * giữa màn dùng chung nội dung. Nội dung chỉ dựng khi `visible` để mỗi lần mở là
 * trạng thái mới (thời điểm "bây giờ", số mặc định).
 */
export function BalanceSheet({
  visible,
  editing,
  wide = false,
  onClose,
}: BalanceSheetProps) {
  useSheetEscapeDismiss(visible, onClose);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={wide ? "fade" : "slide"}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {visible ? (
        <SheetBody
          key={editing?.id ?? "new"}
          editing={editing}
          wide={wide}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function SheetBody({
  editing,
  wide,
  onClose,
}: {
  editing: CheckpointListItem | null;
  wide: boolean;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const create = useCreateCheckpoint();
  const update = useUpdateCheckpoint();
  const remove = useDeleteCheckpoint();
  const all = useCheckpoints();

  const [nowVn] = useState(() => toVnIso(nowIso()));
  const [at, setAt] = useState(editing ? toVnIso(editing.at) : nowVn);
  const [expr, setExpr] = useState(
    editing ? String(Math.abs(editing.amount)) : "0",
  );
  const { height: windowHeight } = useWindowDimensions();
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [overlay, setOverlay] = useState<{
    kind: PickerKind;
    anchor: FieldAnchor;
  } | null>(null);
  const [rootHeight, setRootHeight] = useState(0);
  const rootRef = useRef<ViewRef>(null);

  const balanceQuery = useBalance(editing ? undefined : at);
  const appBalance: number | null = editing
    ? appBalanceOfCheckpoint(editing)
    : (balanceQuery.data?.balance ?? null);
  const appLoading = !editing && balanceQuery.isPending;

  // Số mặc định = số app đang tính, cho tới khi người dùng tự bấm phím.
  useEffect(() => {
    if (editing || touched || appLoading) return;
    setExpr(defaultExpression(appBalance));
  }, [editing, touched, appLoading, appBalance]);

  const calc = evaluateExpression(expr);
  const hasOp = hasOperator(expr);
  // Sửa mà chưa đụng bàn phím: giữ nguyên số gốc (kể cả số âm, bàn phím chưa nhập được).
  const resolved = resolveAmount(
    calc,
    editing && !touched ? editing.amount : null,
  );
  const amount = resolved.ok ? resolved.value : 0;
  const diff = diffInfo(amount, appBalance);
  const busy = create.isPending || update.isPending || remove.isPending;
  const previous = previousCheckpointText(all.data, at, editing?.id);

  const pressKey = (key: CalcKey) => {
    setTouched(true);
    setExpr((e) => applyCalcKey(e, key));
  };
  const equals = () => {
    if (hasOp && calc.ok) {
      setTouched(true);
      setExpr(String(calc.value));
    }
  };

  async function save() {
    setError(null);
    if (!resolved.ok) {
      const msg =
        `Số dư không hợp lệ. ${calc.ok ? "" : CALC_FAILURE_MESSAGE[calc.reason]}`.trim();
      setError(msg);
      showToast({ message: msg, tone: "error" });
      return;
    }
    try {
      if (editing) {
        await update.mutateAsync({
          id: editing.id,
          patch: { at, amount },
        });
      } else {
        await create.mutateAsync({ at, amount });
      }
    } catch (e) {
      const msg = userMessage(e);
      setError(msg);
      showToast({ message: msg, tone: "error" });
      return;
    }
    showToast(editing ? "Đã lưu lần chốt" : "Đã chốt số dư");
    onClose();
  }

  async function doDelete() {
    if (!editing) return;
    try {
      await remove.mutateAsync(editing.id);
    } catch (e) {
      const msg = userMessage(e);
      setConfirmDelete(false);
      setError(msg);
      showToast({ message: msg, tone: "error" });
      return;
    }
    setConfirmDelete(false);
    // DataService chưa có restoreCheckpoint và CheckpointPatch không có deletedAt,
    // nên chưa làm được "Hoàn tác" — thay bằng hộp xác nhận trước khi xoá.
    showToast("Đã xoá lần chốt");
    onClose();
  }

  // Web: bàn phím thật gõ biểu thức (chữ số, + - * / x, =, Backspace, Enter để chốt),
  // bỏ qua khi đang gõ trong ô nhập khác.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || el?.isContentEditable) {
        return;
      }
      if (overlay || confirmDelete || busy) return;
      if (e.key === "Enter") {
        if (e.repeat) return;
        e.preventDefault();
        void save();
      } else if (e.key === "=") {
        e.preventDefault();
        equals();
      } else {
        const key = calcKeyFromKeyboard(e.key);
        if (key) {
          e.preventDefault();
          pressKey(key);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const body = (
    <View
      ref={rootRef}
      collapsable={false}
      onLayout={(e) => setRootHeight(e.nativeEvent.layout.height)}
      accessibilityViewIsModal
      role="dialog"
      aria-label="Chốt số dư"
      style={
        wide
          ? {
              width: "100%",
              maxWidth: 420,
              maxHeight: "92%",
              borderRadius: radius.dialog,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: palette.bg,
              overflow: "hidden",
            }
          : {
              width: "100%",
              maxHeight: "94%",
              borderTopLeftRadius: 26,
              borderTopRightRadius: 26,
              borderTopWidth: 1,
              borderTopColor: palette.bd,
              backgroundColor: palette.bg,
              overflow: "hidden",
            }
      }
    >
      <ScrollColumn
        bottom={{ gap: 20 }}
        contentContainerStyle={{
          paddingTop: 10,
          paddingHorizontal: 16,
          gap: 12,
        }}
      >
        {wide ? null : (
          <View
            style={{
              alignSelf: "center",
              width: 40,
              height: 5,
              borderRadius: 999,
              backgroundColor: palette.s3,
            }}
          />
        )}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <UiText size={18} weight={700} accessibilityRole="header">
            {editing ? "Sửa lần chốt" : "Chốt số dư"}
          </UiText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={onClose}
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: palette.s2,
            }}
          >
            <UiIcon name="close" size={22} color="tx" />
          </Pressable>
        </View>
        <UiText size={13} lineHeight={19} color="tx3">
          Nhập số tiền bạn đang thật sự có (tài khoản, ví, tiền mặt). App ghi
          lại chênh lệch và tính tiếp từ số này.
        </UiText>

        <View
          accessible
          accessibilityLabel={`App đang tính ${appBalance === null ? "chưa có" : formatVnd(appBalance)}`}
          style={{
            paddingVertical: 10,
            paddingHorizontal: 12,
            borderRadius: 14,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
          }}
        >
          <UiText size={12} weight={700} color="tx3">
            App đang tính
          </UiText>
          <UiText
            size={15}
            weight={700}
            color={appBalance !== null && appBalance < 0 ? "err" : "tx"}
          >
            {appLoading
              ? "…"
              : appBalance === null
                ? "—"
                : formatVnd(appBalance)}
          </UiText>
        </View>

        <View style={{ gap: 6 }}>
          <UiText size={12} weight={700} color="tx3">
            Lúc chốt
          </UiText>
          <DateTimeFields
            value={at}
            nowVnIso={nowVn}
            rootRef={rootRef}
            onOpen={(kind, anchor) => setOverlay({ kind, anchor })}
          />
        </View>

        <View
          accessible
          accessibilityRole="text"
          accessibilityLabel={
            resolved.ok
              ? `Số dư thật ${formatVnd(amount)}. ${diff.text}`
              : "Số dư thật không hợp lệ"
          }
          style={{ alignItems: "center", gap: 2, paddingVertical: 6 }}
        >
          <UiText size={12} weight={700} color="tx3">
            Số dư thật
          </UiText>
          {hasOp ? (
            <UiText size={13} color="tx3" numberOfLines={1}>
              {formatExpression(expr)}
            </UiText>
          ) : null}
          {resolved.ok ? (
            <View
              style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}
            >
              <UiText
                size={36}
                lineHeight={44}
                weight={700}
                color={amount < 0 ? "err" : "acc"}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                {formatVnd(amount, { symbol: false })}
              </UiText>
              <UiText size={18} weight={700} color="tx3">
                ₫
              </UiText>
            </View>
          ) : (
            <UiText size={30} lineHeight={44} weight={700} color="err">
              Không hợp lệ
            </UiText>
          )}
          <UiText
            size={13}
            weight={700}
            color={resolved.ok && diff.tone === "ok" ? "ok" : "tx2"}
            align="center"
          >
            {resolved.ok
              ? diff.text
              : calc.ok
                ? ""
                : CALC_FAILURE_MESSAGE[calc.reason]}
          </UiText>
        </View>

        {error ? (
          <UiText size={13} weight={700} color="err" align="center">
            {error}
          </UiText>
        ) : null}

        {editing ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xoá lần chốt"
            disabled={busy}
            onPress={() => setConfirmDelete(true)}
            style={({ pressed }) => ({
              minHeight: 44,
              borderRadius: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              backgroundColor: pressed ? palette.s2 : "transparent",
            })}
          >
            <UiIcon name="delete" size={20} color="err" />
            <UiText size={15} weight={700} color="err">
              Xoá lần chốt
            </UiText>
          </Pressable>
        ) : null}

        {previous ? (
          <UiText size={12} color="tx3" align="center">
            {previous}
          </UiText>
        ) : null}
      </ScrollColumn>

      <CalcKeypad
        onKey={pressKey}
        onEquals={equals}
        onSave={() => void save()}
        equalsDisabled={!hasOp || !calc.ok}
        saveLabel={editing ? "Lưu lần chốt" : "Chốt số dư"}
        saving={busy}
        keyHeight={calcKeyHeight(windowHeight)}
      />

      {overlay ? (
        <DateTimeOverlay
          kind={overlay.kind}
          anchor={overlay.anchor}
          rootHeight={rootHeight}
          value={at}
          nowVnIso={nowVn}
          onChange={(next) => setAt(clampAt(next, toVnIso(nowIso())))}
          onSwitch={(kind) => setOverlay((o) => (o ? { ...o, kind } : o))}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      <Dialog
        visible={confirmDelete}
        variant="danger"
        title="Xoá lần chốt này?"
        description="Số dư sẽ được tính lại từ lần chốt trước đó. Không hoàn tác được."
        confirmLabel="Xoá"
        loading={remove.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void doDelete()}
      />
    </View>
  );

  return (
    <View
      style={{
        flex: 1,
        justifyContent: wide ? "center" : "flex-end",
        alignItems: wide ? "center" : "stretch",
        padding: wide ? 24 : 0,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
      />
      {body}
    </View>
  );
}
