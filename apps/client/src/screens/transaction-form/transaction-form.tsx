import { nowIso, parseVndInput, toVnIso } from "@jars/core";
import { radius, spacing } from "@jars/ui";
import {
  AmountDisplay,
  applyCalcKey,
  Button,
  CALC_FAILURE_MESSAGE,
  type CalcKey,
  CalcKeypad,
  calcKeyHeight,
  evaluateExpression,
  formatExpression,
  hasOperator,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { useDataService } from "../../data/data-provider";
import { userMessage } from "../../data/errors";
import { useMarkBillPaid, useUnmarkBill } from "../../data/jar-plan-queries";
import {
  type MonthRow,
  useCategories,
  useCategoryUsage,
  useCreateTransaction,
  useDeleteTransaction,
  useSetTransactionJar,
  useUpdateTransaction,
} from "../../data/queries";
import { screenState } from "../../ui/screen-state";
import { staleTransactionNotice } from "../balance/balance-logic";
import { JarImpactChip, JarOverrideSheet } from "../jar-impact/jar-impact-chip";
import {
  computeJarImpact,
  type OriginalTxJarRef,
} from "../jar-impact/jar-impact-logic";
import { useJarAssignments } from "../jars/use-jar-assignments";
import type { FieldAnchor } from "./calendar-logic";
import { CategoryCell } from "./category-cell";
import { CategoryDrawer } from "./category-drawer";
import { applyCategory, type DrawerCategory } from "./category-logic";
import {
  DateTimeFields,
  DateTimeOverlay,
  type PickerKind,
  type ViewRef,
} from "./date-time-fields";
import { executeTransactionSave } from "./execute-transaction-save";
import {
  categoriesOfType,
  type FormState,
  formStateFromTransaction,
  gridCategories,
  initialFormState,
  switchType,
  type TxType,
  toTransactionInput,
  validateForm,
} from "./form-logic";
import { NoteField } from "./note-field";
import { TransactionPanelBody } from "./panel-body";
import { buildSaveToastOptions } from "./save-toast";
import { TransactionBillPanelSection } from "./transaction-bill-panel-section";
import { TransactionBillRow } from "./transaction-bill-row";
import { TransactionBillSheet } from "./transaction-bill-sheet";
import { TransactionDeleteDialog } from "./transaction-delete-dialog";
import { useStableWindowHeight } from "./use-stable-window-height";
import { useTransactionBill } from "./use-transaction-bill";
import { useTransactionScreenKeyboard } from "./use-transaction-screen-keyboard";

const FALLBACK_ICON = "more_horiz";

export interface TransactionFormProps {
  /** Giao dịch đang sửa; bỏ trống = thêm mới. */
  transaction?: MonthRow | undefined;
  /** Hũ chọn sẵn khi mở form chi từ mục tiêu. */
  initialJarId?: string | undefined;
  /** Gọi sau khi lưu / xoá xong hoặc khi bấm đóng — màn chứa tự quay về / đóng panel. */
  onDone: () => void;
  /** Chừa khoảng trên cùng (vd inset thanh trạng thái). Mặc định 12. */
  topInset?: number | undefined;
  /** Chừa khoảng dưới cùng cho tấm bàn phím (vd inset thanh điều hướng). Mặc định 0. */
  bottomInset?: number | undefined;
  /**
   * "screen" (mặc định): màn riêng của mobile (header + bàn phím tính).
   * "panel": cột phải desktop (A-07) — header gọn, gõ số tiền bằng bàn phím thật, không keypad.
   */
  variant?: "screen" | "panel" | undefined;
}

const PANEL_CHIP_COUNT = 12;

function currentVnIso(): string {
  return toVnIso(nowIso());
}

interface OverlayState {
  kind: PickerKind;
  anchor: FieldAnchor;
}

/**
 * Form thêm/sửa giao dịch (FR-5…FR-9). Tự chứa: tự lấy danh mục, tự lưu/xoá,
 * tự hiện Toast (cần `ToastProvider` ở gốc). Màn chứa chỉ cần cấp `transaction`
 * (hoặc không) và `onDone`.
 *
 * Biến thể `screen` theo canvas V2Form: header, vùng nội dung cuộn (số tiền, Ngày | Giờ,
 * [ô danh mục][ghi chú]), tấm bàn phím tính dính đáy. Danh mục chọn trong drawer.
 */
export function TransactionForm({
  transaction,
  initialJarId,
  onDone,
  topInset = 12,
  bottomInset = 0,
  variant = "screen",
}: TransactionFormProps) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const router = useRouter();
  const service = useDataService();
  const qc = useQueryClient();
  const windowHeight = useStableWindowHeight();
  const categoriesQuery = useCategories();
  const usageQuery = useCategoryUsage();
  const create = useCreateTransaction();
  const update = useUpdateTransaction();
  const remove = useDeleteTransaction();
  const setTxJar = useSetTransactionJar();
  const markBill = useMarkBillPaid();
  const unmarkBill = useUnmarkBill();

  const categories = categoriesQuery.data ?? [];
  const isEdit = transaction !== undefined;
  const nowVn = useMemo(currentVnIso, []);

  const [state, setState] = useState<FormState>(() =>
    transaction
      ? formStateFromTransaction(
          transaction,
          transaction.category.type,
          toVnIso,
        )
      : initialFormState(nowVn),
  );
  /** Biểu thức số tiền của biến thể `screen` (vd "28000+15000"). */
  const [expr, setExpr] = useState(() =>
    transaction ? String(transaction.amount) : "0",
  );
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Thêm mới: drawer danh mục mở sẵn ngay lúc vào form. Sửa: không tự mở.
  const [catsOpen, setCatsOpen] = useState(!isEdit && variant === "screen");
  const [overlay, setOverlay] = useState<OverlayState | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [jarPickerOpen, setJarPickerOpen] = useState(false);
  const [overrideJarId, setOverrideJarId] = useState<string | null | undefined>(
    () => (transaction ? undefined : initialJarId),
  );
  const [rootHeight, setRootHeight] = useState(0);
  const rootRef = useRef<ViewRef>(null);

  const calc = evaluateExpression(expr);
  const hasOp = hasOperator(expr);
  // Số tiền thực của form: biến thể screen lấy từ biểu thức; panel gõ số thẳng vào `digits`.
  const effective: FormState =
    variant === "screen"
      ? { ...state, digits: calc.ok ? String(calc.value) : "0" }
      : state;

  const jarAssign = useJarAssignments({ includeGoalOverrides: isEdit });
  const originalRef = useMemo<OriginalTxJarRef | undefined>(
    () =>
      transaction
        ? {
            id: transaction.id,
            amount: transaction.amount,
            categoryId: transaction.categoryId,
            categoryType: transaction.category.type,
            occurredAt: transaction.occurredAt,
          }
        : undefined,
    [transaction],
  );
  const liveAmount = parseVndInput(effective.digits) ?? 0;
  const jarChipModel = useMemo(
    () =>
      computeJarImpact({
        jars: jarAssign.selectableExpenseJars,
        categoryJarMap: jarAssign.categoryJarMap,
        txOverrideMap: jarAssign.txOverrideMap,
        selectedOverrideJarId: overrideJarId,
        occurredAt: state.occurredAt,
        categoryId: state.categoryId,
        categoryType: state.type,
        amount: liveAmount,
        original: originalRef,
      }),
    [
      jarAssign.selectableExpenseJars,
      jarAssign.categoryJarMap,
      jarAssign.txOverrideMap,
      overrideJarId,
      state.occurredAt,
      state.categoryId,
      state.type,
      liveAmount,
      originalRef,
    ],
  );
  const jarChipNode = jarChipModel ? (
    <JarImpactChip chip={jarChipModel} onPress={() => setJarPickerOpen(true)} />
  ) : null;
  const effectiveJar = useMemo(
    () =>
      jarChipModel
        ? (jarAssign.selectableExpenseJars.find(
            (j) => j.id === jarChipModel.jarId,
          ) ?? null)
        : null,
    [jarChipModel, jarAssign.selectableExpenseJars],
  );
  const billFlow = useTransactionBill({
    txId: transaction?.id,
    type: state.type,
    categoryId: state.categoryId,
    occurredAt: state.occurredAt,
    todayVn: nowVn.slice(0, 10),
    liveAmount,
    jar: effectiveJar,
    originalAmount: transaction?.amount,
    onAutoFillAmount: (amt) => {
      if (variant === "screen") setExpr(String(amt));
      else patch({ digits: String(amt) });
    },
  });

  const busy =
    create.isPending ||
    update.isPending ||
    remove.isPending ||
    setTxJar.isPending ||
    markBill.isPending ||
    unmarkBill.isPending;
  const errors = submitted ? validateForm(effective) : {};
  const ofType = categoriesOfType(categories, state.type);

  const drawerCategories: DrawerCategory[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    icon: c.icon,
    color: c.color,
    sortOrder: c.sortOrder,
  }));
  const current: {
    name: string;
    icon: string | null;
    color: string | null;
  } | null = (() => {
    const found = categories.find((c) => c.id === state.categoryId);
    if (found) return found;
    // Sửa giao dịch mà danh mục đã bị xoá: vẫn hiện tên/màu cũ.
    if (transaction && transaction.categoryId === state.categoryId) {
      return transaction.category;
    }
    return null;
  })();

  const categoriesState = screenState({
    isPending: categoriesQuery.isPending,
    isError: categoriesQuery.isError,
    isFetching: categoriesQuery.isFetching,
    data: categoriesQuery.data,
    isEmpty: () => ofType.length === 0,
  });
  const categoriesError = categoriesQuery.isError
    ? userMessage(categoriesQuery.error)
    : null;
  const goToCategories = (type: TxType = state.type) => {
    if (variant === "panel") {
      router.navigate("/danh-muc");
    } else {
      router.push({
        pathname: "/danh-muc/[id]",
        params: { id: "new", type },
      });
    }
  };

  const patch = (p: Partial<FormState>) => setState((s) => ({ ...s, ...p }));

  /** Câu nhắc nếu giao dịch nằm trước lần chốt mới nhất (không làm đổi số dư). */
  async function staleNotice(occurredAts: string[]): Promise<string | null> {
    try {
      return staleTransactionNotice(
        occurredAts,
        await service.listCheckpoints(),
      );
    } catch {
      return null; // chỉ là lời nhắc, không chặn luồng lưu
    }
  }

  async function save() {
    setSubmitted(true);
    setSaveError(null);
    if (variant === "screen" && !calc.ok) {
      setSaveError(
        `Số tiền không hợp lệ. ${CALC_FAILURE_MESSAGE[calc.reason]}`,
      );
      return;
    }
    const input = toTransactionInput(effective);
    if (!input) return;

    let result: Awaited<ReturnType<typeof executeTransactionSave>>;
    try {
      result = await executeTransactionSave({
        service,
        transactionId: transaction?.id,
        input,
        type: state.type,
        overrideJarId,
        categoryName: current?.name,
        jarImpact: jarChipModel,
        effectiveJar,
        todayVn: nowVn.slice(0, 10),
        existingMark: billFlow.existingMark,
        billSelection: billFlow.selection,
        billModel: billFlow.model,
        original: transaction
          ? {
              amount: transaction.amount,
              categoryId: transaction.categoryId,
              occurredAt: transaction.occurredAt,
            }
          : undefined,
        mutations: {
          createTx: (v) => create.mutateAsync(v),
          updateTx: (v) => update.mutateAsync(v),
          setTxJar: (v) => setTxJar.mutateAsync(v),
          markBillPaid: (v) => markBill.mutateAsync(v),
          unmarkBill: (id) => unmarkBill.mutateAsync(id),
        },
        staleNotice,
      });
    } catch (e) {
      setSaveError(userMessage(e));
      return;
    }

    showToast(
      buildSaveToastOptions({
        isEdit,
        jarImpact: jarChipModel,
        staleNotice: result.staleNotice,
        billNotice: result.billNotice,
        onViewJar: (jarId) => router.push(`/hu/${jarId}`),
      }),
    );
    onDone();
  }

  const pressKey = (key: CalcKey) => setExpr((e) => applyCalcKey(e, key));
  const equals = () => {
    if (hasOp && calc.ok) setExpr(String(calc.value));
  };

  useTransactionScreenKeyboard({
    enabled: variant === "screen",
    blocked: Boolean(
      catsOpen || overlay || deleteOpen || busy || billFlow.sheetOpen,
    ),
    onSave: () => void save(),
    onEquals: equals,
    onPressKey: pressKey,
  });

  const deleteDialog = (
    <TransactionDeleteDialog
      visible={deleteOpen}
      transaction={transaction}
      type={state.type}
      loading={remove.isPending}
      service={service}
      qc={qc}
      removeMutate={(id) => remove.mutateAsync(id)}
      staleNotice={staleNotice}
      showToast={showToast}
      onError={setSaveError}
      onCancel={() => setDeleteOpen(false)}
      onDeleted={onDone}
    />
  );

  const drawer = catsOpen ? (
    <CategoryDrawer
      categories={drawerCategories}
      usage={usageQuery.data}
      selectedId={state.categoryId}
      initialTab={state.type}
      bottomInset={bottomInset}
      onSelect={(c) => {
        setState((s) => applyCategory(s, c));
        if (!initialJarId || c.type !== "expense") {
          setOverrideJarId(undefined);
        }
        setCatsOpen(false);
      }}
      onClose={() => setCatsOpen(false)}
      onAdd={(type) => {
        setCatsOpen(false);
        goToCategories(type);
      }}
    />
  ) : null;

  const dateTimeOverlay = overlay ? (
    <DateTimeOverlay
      kind={overlay.kind}
      anchor={overlay.anchor}
      rootHeight={rootHeight}
      value={state.occurredAt}
      nowVnIso={nowVn}
      onChange={(occurredAt) => patch({ occurredAt })}
      onSwitch={(kind) => setOverlay({ kind, anchor: overlay.anchor })}
      onClose={() => setOverlay(null)}
    />
  ) : null;

  const jarOverrideModal = (
    <JarOverrideSheet
      visible={jarPickerOpen}
      categoryName={current?.name ?? "Chi"}
      jars={jarAssign.selectableExpenseJars}
      selectedJarId={jarChipModel?.jarId ?? null}
      defaultJarId={jarChipModel?.defaultJarId ?? null}
      onSelect={(id) => setOverrideJarId(id)}
      onClose={() => setJarPickerOpen(false)}
    />
  );

  if (variant === "panel") {
    const chips = gridCategories(
      ofType,
      state.categoryId,
      PANEL_CHIP_COUNT,
    ).map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon ?? FALLBACK_ICON,
      color: c.color ?? palette.tx2,
    }));
    return (
      <View
        ref={rootRef}
        collapsable={false}
        onLayout={(e) => setRootHeight(e.nativeEvent.layout.height)}
        style={{ flex: 1, minHeight: 0 }}
      >
        <TransactionPanelBody
          isEdit={isEdit}
          busy={busy}
          state={state}
          errors={errors}
          saveError={saveError}
          chips={chips}
          categoriesState={categoriesState}
          categoriesError={categoriesError}
          nowVnIso={nowVn}
          rootRef={rootRef}
          onOpenPicker={(kind, anchor) => setOverlay({ kind, anchor })}
          onRetryCategories={() => {
            void categoriesQuery.refetch();
          }}
          onGoToCategories={() => goToCategories()}
          onClose={onDone}
          onDelete={() => setDeleteOpen(true)}
          onSave={() => void save()}
          onType={(t) => {
            setOverrideJarId(undefined);
            setState((s) => switchType(s, t, categories));
          }}
          onPatch={patch}
          onOpenAllCategories={() => setCatsOpen(true)}
          jarChip={jarChipNode}
          billSection={
            billFlow.model ? (
              <TransactionBillPanelSection
                model={billFlow.model}
                onSelectMonth={billFlow.selectMonth}
                onToggleBill={billFlow.toggleBill}
              />
            ) : null
          }
        />
        {dateTimeOverlay}
        {drawer}
        {deleteDialog}
        {jarOverrideModal}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, minHeight: 0 }}
    >
      <View
        ref={rootRef}
        collapsable={false}
        onLayout={(e) => setRootHeight(e.nativeEvent.layout.height)}
        style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: topInset,
            paddingBottom: 8,
            paddingHorizontal: spacing[4],
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={onDone}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.button,
              backgroundColor: palette.s1,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiIcon name="close" size={22} color="tx" />
          </Pressable>
          <UiText size={18} weight={700} accessibilityRole="header">
            {isEdit ? "Sửa giao dịch" : "Thêm giao dịch"}
          </UiText>
          {isEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xoá giao dịch"
              disabled={busy}
              onPress={() => setDeleteOpen(true)}
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.button,
                borderWidth: 1,
                borderColor: palette.err,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UiIcon name="delete" size={22} color="err" />
            </Pressable>
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>

        {/* Chỉ vùng này cuộn; tấm bàn phím bên dưới luôn dính đáy nên Lưu luôn thấy được. */}
        <ScrollColumn
          // Tấm bàn phím nằm trong luồng (ngoài vùng cuộn) nên chỉ cần khoảng thở nhỏ.
          bottom={{ gap: spacing[4] }}
          contentContainerStyle={{
            flexGrow: 1,
            gap: 14,
            paddingTop: 4,
            paddingHorizontal: spacing[4],
          }}
        >
          <View
            style={{
              flexGrow: 1,
              flexShrink: 0,
              minHeight: 78,
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <AmountDisplay
              digits={effective.digits}
              type={state.type}
              expression={formatExpression(expr)}
              invalid={!calc.ok}
            />
            {jarChipNode}
          </View>
          {errors.amount && calc.ok ? (
            <UiText size={13} weight={600} color="err" align="center">
              {errors.amount}
            </UiText>
          ) : null}

          <DateTimeFields
            value={state.occurredAt}
            nowVnIso={nowVn}
            rootRef={rootRef}
            onOpen={(kind, anchor) => setOverlay({ kind, anchor })}
          />

          <View style={{ flexDirection: "row", gap: 8 }}>
            <CategoryCell
              category={current}
              type={state.type}
              hasError={Boolean(errors.category)}
              onPress={() => setCatsOpen(true)}
            />
            <NoteField
              value={state.note}
              onChangeText={(note) => patch({ note })}
              hasError={Boolean(errors.note)}
            />
          </View>

          {billFlow.model ? (
            <TransactionBillRow
              model={billFlow.model}
              onToggleSingle={billFlow.toggleBill}
              onOpenSheet={billFlow.openSheet}
            />
          ) : null}

          {errors.category ? (
            <UiText size={13} weight={600} color="err">
              {errors.category}
            </UiText>
          ) : null}
          {errors.note ? (
            <UiText size={13} weight={600} color="err">
              {errors.note}
            </UiText>
          ) : null}
          {categoriesError ? (
            <View
              accessibilityRole="alert"
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <UiText size={13} color="err" style={{ flex: 1 }}>
                {categoriesError}
              </UiText>
              <Button
                label="Thử lại"
                variant="secondary"
                iconName="refresh"
                onPress={() => {
                  void categoriesQuery.refetch();
                }}
              />
            </View>
          ) : null}
          {saveError ? (
            <UiText
              size={13}
              weight={600}
              color="err"
              accessibilityRole="alert"
            >
              {saveError}
            </UiText>
          ) : null}
        </ScrollColumn>

        <CalcKeypad
          onKey={pressKey}
          onEquals={equals}
          onSave={() => void save()}
          equalsDisabled={!hasOp || !calc.ok}
          saveLabel={isEdit ? "Lưu thay đổi" : "Lưu"}
          saving={busy}
          keyHeight={calcKeyHeight(windowHeight)}
          bottomInset={bottomInset}
        />

        {dateTimeOverlay}
        {drawer}
      </View>
      {deleteDialog}
      {jarOverrideModal}
      <TransactionBillSheet
        visible={billFlow.sheetOpen}
        model={billFlow.model}
        categoryName={current?.name ?? "Chi"}
        onSelectMonth={billFlow.selectMonth}
        onPick={billFlow.pickBill}
        onClear={billFlow.clearBill}
        onClose={billFlow.closeSheet}
      />
    </KeyboardAvoidingView>
  );
}
