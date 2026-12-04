import { radius } from "@jars/ui";
import {
  Button,
  Pressable,
  ScrollColumn,
  SegmentedControl,
  TextArea,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import type { ReactNode, RefObject } from "react";
import { TextInput, View } from "react-native";
import type { ScreenState } from "../../ui/screen-state";
import type { FieldAnchor } from "./calendar-logic";
import {
  DateTimeFields,
  type PickerKind,
  type ViewRef,
} from "./date-time-fields";
import type { FormErrors, FormState, TxType } from "./form-logic";
import { PanelCategoryChips, type PanelChip } from "./panel-category-chips";
import { digitsFromText, groupDigits } from "./panel-logic";

export type { PanelChip };

export interface TransactionPanelBodyProps {
  isEdit: boolean;
  busy: boolean;
  state: FormState;
  errors: FormErrors;
  saveError: string | null;
  chips: readonly PanelChip[];
  categoriesState: ScreenState;
  categoriesError: string | null;
  onRetryCategories: () => void;
  onGoToCategories: () => void;
  onClose: () => void;
  onDelete: () => void;
  onSave: () => void;
  onType: (t: TxType) => void;
  onPatch: (p: Partial<FormState>) => void;
  onOpenAllCategories: () => void;
  /** ISO giờ VN của "bây giờ" (nhãn Hôm nay / Hôm qua, ngày tương lai). */
  nowVnIso: string;
  /** Khung gốc của panel, nơi form đặt lớp phủ Ngày / Giờ. */
  rootRef: RefObject<ViewRef | null>;
  onOpenPicker: (kind: PickerKind, anchor: FieldAnchor) => void;
  /** Chip hũ hiện dưới ô số tiền (khi chọn danh mục Chi). */
  jarChip?: ReactNode;
  /** Khối tích chọn khoản cố định dưới danh mục (khi hũ chi tiêu có khoản). */
  billSection?: ReactNode;
}

/** Thân form dạng panel cột phải desktop (canvas Desktop.dc.html): gọn, gõ số bằng bàn phím thật; Ngày/Giờ dùng cửa sổ nổi chung với màn mobile. */
export function TransactionPanelBody(p: TransactionPanelBodyProps) {
  const { palette, familyFor } = useJarsUi();
  const { state, errors } = p;
  const amountColor = state.type === "income" ? palette.inc : palette.exp;
  const family = familyFor(700);

  return (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: palette.s1,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: palette.bd,
        overflow: "hidden",
      }}
    >
      {/* Tiêu đề + nút đóng đứng yên; thân cuộn; hàng Lưu/Xoá bên dưới nằm trong luồng. */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: 20,
          paddingBottom: 14,
        }}
      >
        <UiText size={18} weight={700} accessibilityRole="header">
          {p.isEdit ? "Sửa giao dịch" : "Thêm giao dịch"}
        </UiText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng"
          onPress={p.onClose}
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: palette.s2,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="close" size={22} color="tx" />
        </Pressable>
      </View>
      <ScrollColumn
        bottom={{ gap: 8 }}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
      >
        <SegmentedControl<TxType>
          accessibilityLabel="Loại giao dịch"
          value={state.type}
          onChange={p.onType}
          options={[
            { value: "expense", label: "Chi", tone: "expense" },
            { value: "income", label: "Thu", tone: "income" },
          ]}
        />

        <View style={{ gap: 6 }}>
          <UiText size={13} weight={600} color="tx2">
            Số tiền
          </UiText>
          <TextInput
            accessibilityLabel="Số tiền"
            inputMode="numeric"
            keyboardType="number-pad"
            value={groupDigits(state.digits)}
            placeholder="0"
            placeholderTextColor={palette.tx3}
            onChangeText={(t) => p.onPatch({ digits: digitsFromText(t) })}
            onSubmitEditing={p.onSave}
            style={{
              height: 52,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: errors.amount ? palette.err : palette.bd,
              backgroundColor: palette.s2,
              color: amountColor,
              paddingHorizontal: 14,
              fontSize: 22,
              fontWeight: "700",
              ...(family ? { fontFamily: family } : null),
            }}
          />
          {errors.amount ? (
            <UiText size={13} weight={600} color="err">
              {errors.amount}
            </UiText>
          ) : null}
          {p.jarChip ? (
            <View style={{ alignItems: "flex-start", paddingTop: 2 }}>
              {p.jarChip}
            </View>
          ) : null}
        </View>

        <PanelCategoryChips
          type={state.type}
          selectedId={state.categoryId}
          categoryError={errors.category}
          chips={p.chips}
          categoriesState={p.categoriesState}
          categoriesError={p.categoriesError}
          onSelect={(categoryId) => p.onPatch({ categoryId })}
          onOpenAll={p.onOpenAllCategories}
          onRetry={p.onRetryCategories}
          onGoToCategories={p.onGoToCategories}
        />

        {p.billSection}

        <DateTimeFields
          value={state.occurredAt}
          nowVnIso={p.nowVnIso}
          rootRef={p.rootRef}
          onOpen={p.onOpenPicker}
        />

        <TextArea
          label="Ghi chú"
          rows={2}
          value={state.note}
          onChangeText={(note) => p.onPatch({ note })}
          maxLength={500}
          error={errors.note}
          containerStyle={{ gap: 6 }}
        />
      </ScrollColumn>
      <View style={{ padding: 20, paddingTop: 8, gap: 8 }}>
        {p.saveError ? (
          <UiText size={13} weight={600} color="err">
            {p.saveError}
          </UiText>
        ) : null}

        <View style={{ flexDirection: "row", gap: 8 }}>
          {p.isEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xoá giao dịch"
              disabled={p.busy}
              onPress={p.onDelete}
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: palette.err,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UiIcon name="delete" size={22} color="err" />
            </Pressable>
          ) : null}
          <View style={{ flex: 1 }}>
            <Button
              label={p.isEdit ? "Lưu thay đổi" : "Lưu"}
              fullWidth
              loading={p.busy}
              onPress={p.onSave}
              style={{ minHeight: 48, borderRadius: radius.lg }}
            />
          </View>
        </View>
      </View>
    </View>
  );
}
