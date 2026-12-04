import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { mixHex, tint } from "../jars/jar-shared";
import type { BillSubTone } from "./transaction-bill-display";
import type {
  TransactionBillModel,
  TransactionBillMonthTab,
  TransactionBillOption,
} from "./transaction-bill-logic";

export interface TransactionBillPanelSectionProps {
  model: TransactionBillModel;
  onSelectMonth: (month: string) => void;
  onToggleBill: (option: TransactionBillOption) => void;
}

function subColor(tone: BillSubTone): "ok" | "warn" | "tx2" | "tx3" {
  if (tone === "ok") return "ok";
  if (tone === "warn") return "warn";
  return tone === "normal" ? "tx2" : "tx3";
}

/** Khối chọn khoản cố định trong panel Desktop (`V2DesktopFormKhoanCoDinh.dc.html`). */
export function TransactionBillPanelSection({
  model,
  onSelectMonth,
  onToggleBill,
}: TransactionBillPanelSectionProps) {
  const { palette } = useJarsUi();
  const [expanded, setExpanded] = useState(false);
  const primary =
    model.sameCatItems.length > 0
      ? model.sameCatItems
      : model.otherItems.slice(0, 2);
  const primaryIds = new Set(primary.map((b) => b.billId));
  const extra = [...model.otherItems, ...model.doneItems].filter(
    (b) => !primaryIds.has(b.billId),
  );
  const visible = expanded ? [...primary, ...extra] : primary;

  return (
    <View
      style={{
        padding: 12,
        borderRadius: 14,
        backgroundColor: palette.s2,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 8,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <UiText
          size={13}
          weight={700}
          color="tx2"
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {`Khoản cố định · ${model.jarName}`}
        </UiText>
        <PanelMonthTabs tabs={model.monthTabs} onSelect={onSelectMonth} />
      </View>
      {visible.map((b) => (
        <PanelBillRow
          key={b.billId}
          option={b}
          onToggle={() => onToggleBill(b)}
        />
      ))}
      {extra.length > 0 ? (
        <Pressable
          onPress={() => setExpanded((v) => !v)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            alignSelf: "flex-start",
          }}
        >
          <UiText size={12} weight={700} color="acc">
            {expanded
              ? "Thu gọn"
              : `Xem thêm ${extra.length} khoản khác của ${model.jarName}`}
          </UiText>
          <UiIcon
            name={expanded ? "expand_less" : "expand_more"}
            size={16}
            color="acc"
          />
        </Pressable>
      ) : null}
      {model.isZeroAmount ? (
        <UiText size={11} weight={600} color="tx3">
          Tích chọn sẽ tự điền số tiền còn phải chi.
        </UiText>
      ) : null}
    </View>
  );
}

function PanelMonthTabs({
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
        padding: 2,
        borderRadius: 10,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
      }}
    >
      {tabs.map((t) => (
        <Pressable
          key={t.month}
          accessibilityRole="radio"
          accessibilityState={{ selected: t.selected, checked: t.selected }}
          onPress={() => onSelect(t.month)}
          style={{
            height: 26,
            paddingHorizontal: 8,
            borderRadius: 8,
            backgroundColor: t.selected ? palette.s3 : "transparent",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiText
            size={11}
            weight={700}
            color={t.selected && t.isPrev ? "warn" : "tx"}
          >
            {t.shortLabel}
          </UiText>
        </Pressable>
      ))}
    </View>
  );
}

function PanelBillRow({
  option,
  onToggle,
}: {
  option: TransactionBillOption;
  onToggle: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: option.isSelected }}
      onPress={onToggle}
      style={{
        minHeight: 48,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: option.isSelected ? palette.acc : palette.bd,
        backgroundColor: option.isSelected
          ? mixHex(palette.acc, palette.s1, 0.09)
          : palette.s1,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <UiIcon
        name={option.isSelected ? "check_box" : "check_box_outline_blank"}
        size={20}
        color={option.isSelected ? "acc" : "tx3"}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <UiText
            size={13}
            weight={700}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {option.name}
          </UiText>
          {option.sameCategory ? (
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: 999,
                backgroundColor: tint(palette.acc, 0.18),
              }}
            >
              <UiText size={10} weight={700} color="acc">
                Cùng danh mục
              </UiText>
            </View>
          ) : null}
        </View>
        <UiText
          size={11}
          weight={700}
          color={subColor(option.subTone)}
          numberOfLines={1}
        >
          {option.subText}
        </UiText>
      </View>
      <UiText size={13} weight={700}>
        {option.amountText}
      </UiText>
    </Pressable>
  );
}
