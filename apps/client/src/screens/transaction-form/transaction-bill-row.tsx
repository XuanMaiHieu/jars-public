import { radius } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { mixHex, tint } from "../jars/jar-shared";
import type { BillSubTone } from "./transaction-bill-display";
import type {
  TransactionBillModel,
  TransactionBillOption,
} from "./transaction-bill-logic";

export interface TransactionBillRowProps {
  model: TransactionBillModel;
  onToggleSingle: (option: TransactionBillOption) => void;
  onOpenSheet: () => void;
}

function subColorOf(tone: BillSubTone): "ok" | "warn" | "tx2" | "tx3" {
  if (tone === "ok") return "ok";
  if (tone === "warn") return "warn";
  return tone === "normal" ? "tx2" : "tx3";
}

/** Hàng tích nhanh khoản cố định trên form Mobile (`V2FormKhoanCoDinh.dc.html`). */
export function TransactionBillRow({
  model,
  onToggleSingle,
  onOpenSheet,
}: TransactionBillRowProps) {
  const { palette } = useJarsUi();
  const single = model.selectedOption ?? model.singleQuickOption;
  const selected = model.selectedOption !== null;
  const activeTab = model.monthTabs.find((t) => t.selected);

  return (
    <View
      style={{
        minHeight: 54,
        paddingVertical: 8,
        paddingLeft: 12,
        paddingRight: 10,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: selected
          ? mixHex(palette.acc, palette.bd, 0.55)
          : palette.bd,
        backgroundColor: selected
          ? mixHex(palette.acc, palette.s1, 0.09)
          : palette.s1,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      {single ? (
        <SingleBillContent
          single={single}
          selected={selected}
          monthLabel={activeTab?.fullLabel ?? ""}
          isPrevMonth={Boolean(activeTab?.isPrev)}
          isZeroAmount={model.isZeroAmount}
          onToggle={() => onToggleSingle(single)}
          onOpenSheet={onOpenSheet}
        />
      ) : (
        <MultiBillContent model={model} onOpenSheet={onOpenSheet} />
      )}
    </View>
  );
}

function BillMonthPill({ label, isPrev }: { label: string; isPrev: boolean }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        paddingHorizontal: 7,
        paddingVertical: 1,
        borderRadius: 999,
        backgroundColor: isPrev ? tint(palette.warn, 0.18) : palette.s2,
      }}
    >
      <UiText size={11} weight={700} color={isPrev ? "warn" : "tx2"}>
        {label}
      </UiText>
    </View>
  );
}

function SingleBillContent(p: {
  single: TransactionBillOption;
  selected: boolean;
  monthLabel: string;
  isPrevMonth: boolean;
  isZeroAmount: boolean;
  onToggle: () => void;
  onOpenSheet: () => void;
}) {
  const { palette } = useJarsUi();
  const title = p.selected
    ? `Đã chi: ${p.single.name}`
    : `Đánh dấu chi: ${p.single.name}`;
  const subText = p.selected
    ? p.single.subText
    : `${p.monthLabel} · còn ${p.single.amountText}${p.isZeroAmount ? " · Tự điền khi tích" : ""}`;

  return (
    <>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: p.selected }}
        accessibilityLabel={title}
        onPress={p.onToggle}
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <UiIcon
          name={p.selected ? "check_box" : "check_box_outline_blank"}
          size={22}
          color={p.selected ? "acc" : "tx3"}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <UiText
              size={14}
              weight={700}
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {title}
            </UiText>
            {p.selected ? (
              <BillMonthPill label={p.monthLabel} isPrev={p.isPrevMonth} />
            ) : null}
          </View>
          <UiText
            size={12}
            weight={700}
            color={p.selected ? subColorOf(p.single.subTone) : "tx3"}
            numberOfLines={1}
          >
            {subText}
          </UiText>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={p.onOpenSheet}
        style={{
          height: 32,
          paddingHorizontal: 10,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: palette.bd,
          backgroundColor: palette.s2,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiText size={12} weight={700} color="tx2">
          {p.selected ? "Đổi" : "Khác"}
        </UiText>
      </Pressable>
    </>
  );
}

function MultiBillContent({
  model,
  onOpenSheet,
}: {
  model: TransactionBillModel;
  onOpenSheet: () => void;
}) {
  const { palette } = useJarsUi();
  const count = model.sameCatItems.length;
  const subText =
    count > 0
      ? `${count} khoản gợi ý: ${model.sameCatItems.map((b) => b.name).join(", ")}`
      : `${model.otherItems.length} khoản trong hũ`;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpenSheet}
      style={{
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 10,
          backgroundColor: palette.s2,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiIcon name="receipt_long" size={19} color="acc" />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <UiText size={14} weight={700} numberOfLines={1}>
          {`Khoản cố định · ${model.jarName}`}
        </UiText>
        <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
          {subText}
        </UiText>
      </View>
      <View
        style={{
          height: 32,
          paddingHorizontal: 10,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: palette.bd,
          backgroundColor: palette.s2,
          flexDirection: "row",
          alignItems: "center",
          gap: 2,
        }}
      >
        <UiText size={12} weight={700} color="tx2">
          Chọn
        </UiText>
        <UiIcon name="expand_more" size={16} color="tx2" />
      </View>
    </Pressable>
  );
}
