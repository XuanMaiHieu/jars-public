import { spacing } from "@jars/ui";
import {
  Button,
  Pressable,
  ResponsiveSheet,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import type {
  TransactionBillModel,
  TransactionBillMonthTab,
  TransactionBillOption,
} from "./transaction-bill-logic";
import { TransactionBillOptionRow } from "./transaction-bill-option";

export interface TransactionBillSheetProps {
  visible: boolean;
  model: TransactionBillModel | null;
  categoryName: string;
  onSelectMonth: (month: string) => void;
  onPick: (option: TransactionBillOption) => void;
  onClear: () => void;
  onClose: () => void;
}

/** Bottom sheet chọn khoản cố định & tháng áp dụng (`V2FormKhoanCoDinh.dc.html`). */
export function TransactionBillSheet(p: TransactionBillSheetProps) {
  if (!p.visible || !p.model) return null;
  return (
    <ResponsiveSheet
      visible={p.visible}
      onClose={p.onClose}
      title={`Khoản cố định · ${p.model.jarName}`}
      size="sm"
    >
      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: spacing[4],
          paddingBottom: spacing[4],
          gap: 10,
        }}
      >
        <UiText size={12} weight={600} color="tx3">
          Chọn 1 khoản để đánh dấu đã chi cho giao dịch này
        </UiText>
        <BillMonthTabs tabs={p.model.monthTabs} onSelect={p.onSelectMonth} />
        <BillGroups
          model={p.model}
          categoryName={p.categoryName}
          onPick={p.onPick}
        />
        {p.model.selectedOption ? (
          <Button
            label="Không gắn khoản cố định"
            variant="secondary"
            fullWidth
            onPress={p.onClear}
          />
        ) : null}
        {p.model.isZeroAmount ? (
          <UiText size={12} weight={600} color="tx3" align="center">
            Chọn khoản khi số tiền bằng 0 sẽ tự điền số tiền còn phải chi.
          </UiText>
        ) : null}
      </ScrollColumn>
    </ResponsiveSheet>
  );
}

function BillMonthTabs({
  tabs,
  onSelect,
}: {
  tabs: readonly TransactionBillMonthTab[];
  onSelect: (m: string) => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 14,
        backgroundColor: palette.s2,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 4,
      }}
    >
      {tabs.map((t) => (
        <Pressable
          key={t.month}
          accessibilityRole="radio"
          accessibilityState={{ selected: t.selected, checked: t.selected }}
          onPress={() => onSelect(t.month)}
          style={{
            flex: 1,
            height: 38,
            borderRadius: 10,
            backgroundColor: t.selected ? palette.s3 : "transparent",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiText
            size={13}
            weight={700}
            color={t.selected && t.isPrev ? "warn" : "tx"}
          >
            {t.fullLabel}
          </UiText>
        </Pressable>
      ))}
    </View>
  );
}

function BillGroups({
  model,
  categoryName,
  onPick,
}: {
  model: TransactionBillModel;
  categoryName: string;
  onPick: (o: TransactionBillOption) => void;
}) {
  return (
    <>
      {model.sameCatItems.length > 0 ? (
        <OptionGroup title={`Cùng danh mục (${categoryName})`}>
          {model.sameCatItems.map((b) => (
            <TransactionBillOptionRow
              key={b.billId}
              option={b}
              showSuggestBadge
              onPick={() => onPick(b)}
            />
          ))}
        </OptionGroup>
      ) : null}
      {model.otherItems.length > 0 ? (
        <OptionGroup title={`Khoản khác trong ${model.jarName}`}>
          {model.otherItems.map((b) => (
            <TransactionBillOptionRow
              key={b.billId}
              option={b}
              onPick={() => onPick(b)}
            />
          ))}
        </OptionGroup>
      ) : null}
      {model.doneItems.length > 0 ? (
        <DoneBillsAccordion items={model.doneItems} onPick={onPick} />
      ) : null}
    </>
  );
}

function DoneBillsAccordion({
  items,
  onPick,
}: {
  items: readonly TransactionBillOption[];
  onPick: (o: TransactionBillOption) => void;
}) {
  const [showDone, setShowDone] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        onPress={() => setShowDone((v) => !v)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          alignSelf: "flex-start",
        }}
      >
        <UiText size={12} weight={700} color="tx3">
          {showDone
            ? `Ẩn khoản đã chi / bỏ qua (${items.length})`
            : `Đã chi / bỏ qua (${items.length})`}
        </UiText>
        <UiIcon
          name={showDone ? "expand_less" : "expand_more"}
          size={16}
          color="tx3"
        />
      </Pressable>
      {showDone
        ? items.map((b) => (
            <TransactionBillOptionRow
              key={b.billId}
              option={b}
              onPick={() => onPick(b)}
            />
          ))
        : null}
    </View>
  );
}

function OptionGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 6 }}>
      <UiText size={11} weight={700} color="tx3">
        {title.toUpperCase()}
      </UiText>
      {children}
    </View>
  );
}
