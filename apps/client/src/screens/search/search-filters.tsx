import type { Category } from "@jars/core";
import { radius, SCRIM } from "@jars/ui";
import {
  applyKeypadKey,
  CategoryIcon,
  dim,
  type KeypadKey,
  NumericKeypad,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
} from "@jars/ui/components";
import { type ReactNode, useEffect, useState } from "react";
import {
  Modal,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { CalendarPopover } from "../transaction-form/date-time-popovers";
import {
  AMOUNT_PRESETS,
  amountFieldText,
  amountToDigits,
  buildCategoryGroups,
  categoryApplyLabel,
  DATE_OPTIONS,
  dateOptionHint,
  digitsToAmount,
  type FilterPatch,
  pruneCategoriesForType,
  shortDate,
  toggleId,
  validateAmountRange,
  validateDateRange,
} from "./search-logic";
import type { SearchFilters } from "./search-params";

export type FilterKind = "type" | "date" | "cat" | "amount";

export const FILTER_TITLES: Record<FilterKind, string> = {
  type: "Loại giao dịch",
  date: "Thời gian",
  cat: "Danh mục",
  amount: "Số tiền",
};

export interface FilterPanelProps {
  kind: FilterKind;
  filters: SearchFilters;
  /** `YYYY-MM-DD` hôm nay (giờ VN). */
  today: string;
  /** Mọi danh mục, gồm cả đã xoá. */
  categories: readonly Category[];
  /** Số giao dịch còn sống theo danh mục. */
  usage: ReadonlyMap<string, number>;
  onApply: (patch: FilterPatch) => void;
  onClose: () => void;
}

/* ---------------- Khung: bottom sheet (mobile) ---------------- */

export function FilterSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { palette } = useJarsUi();
  const { height } = useWindowDimensions();
  useSheetEscapeDismiss(true, onClose);
  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
        />
        <View
          accessibilityViewIsModal
          accessibilityLabel={title}
          style={{
            maxHeight: height * 0.78,
            paddingTop: 10,
            paddingHorizontal: 16,
            paddingBottom: 20,
            gap: 12,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            borderTopWidth: 1,
            borderTopColor: palette.bd,
            backgroundColor: palette.bg,
          }}
        >
          <View
            style={{
              alignSelf: "center",
              width: 40,
              height: 5,
              borderRadius: 999,
              backgroundColor: palette.s3,
            }}
          />
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <UiText size={18} weight={700} accessibilityRole="header">
              {title}
            </UiText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              style={{
                width: dim.touch,
                height: dim.touch,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: palette.s2,
              }}
            >
              <UiIcon name="close" color="tx" />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

/* ---------------- Khung: popover nổi (desktop) ---------------- */

/**
 * Popover neo ngay dưới chip. Đặt trong khung `position: relative` của cột kết quả;
 * lớp trong suốt phía sau bắt chạm ngoài để đóng.
 */
export function FilterPopover({
  title,
  top,
  left,
  width = 320,
  onClose,
  children,
}: {
  title: string;
  top: number;
  left: number;
  width?: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const { palette } = useJarsUi();
  const { height } = useWindowDimensions();
  const maxHeight = Math.max(260, Math.min(560, height - top - 24));
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { zIndex: 5 }]}
      />
      <View
        accessibilityViewIsModal
        accessibilityLabel={title}
        style={{
          position: "absolute",
          zIndex: 6,
          top,
          left,
          width,
          maxHeight,
          overflow: "hidden",
          padding: 8,
          gap: 8,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: palette.bd,
          backgroundColor: palette.s1,
          ...(Platform.OS === "web"
            ? ({ boxShadow: `0 18px 48px ${SCRIM}` } as Record<string, string>)
            : null),
        }}
      >
        {children}
      </View>
    </>
  );
}

/* ---------------- Thành phần chung ---------------- */

function PrimaryButton({
  label,
  disabled = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 52,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: palette.acc,
        opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
      })}
    >
      <UiText size={17} weight={700} color="accTx">
        {label}
      </UiText>
    </Pressable>
  );
}

function RadioRow({
  label,
  hint,
  selected,
  first,
  onPress,
}: {
  label: string;
  hint?: string | undefined;
  selected: boolean;
  first: boolean;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={hint ? `${label}, ${hint}` : label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed, hovered }) => ({
        minHeight: 52,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.bd,
        backgroundColor: pressed || hovered ? palette.s2 : "transparent",
      })}
    >
      <UiText size={15} weight={700} color={selected ? "acc" : "tx"}>
        {label}
      </UiText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {hint ? (
          <UiText size={13} color="tx3">
            {hint}
          </UiText>
        ) : null}
        <View style={{ width: 22 }}>
          {selected ? <UiIcon name="check" size={20} color="acc" /> : null}
        </View>
      </View>
    </Pressable>
  );
}

function RadioGroup({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        borderRadius: 18,
        overflow: "hidden",
      }}
    >
      {children}
    </View>
  );
}

function ErrorLine({ text }: { text: string }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite">
      <UiText size={13} weight={600} color="err">
        {text}
      </UiText>
    </View>
  );
}

/* ---------------- Loại ---------------- */

const TYPE_OPTIONS: readonly {
  value: SearchFilters["type"];
  label: string;
}[] = [
  { value: "all", label: "Tất cả" },
  { value: "expense", label: "Chi" },
  { value: "income", label: "Thu" },
];

function TypePanel({
  filters,
  categories,
  onApply,
  onClose,
}: FilterPanelProps) {
  return (
    <RadioGroup label={FILTER_TITLES.type}>
      {TYPE_OPTIONS.map((o, i) => (
        <RadioRow
          key={o.value}
          label={o.label}
          first={i === 0}
          selected={filters.type === o.value}
          onPress={() => {
            onApply({
              type: o.value,
              categoryIds: pruneCategoriesForType(
                filters.categoryIds,
                o.value,
                categories,
              ),
            });
            onClose();
          }}
        />
      ))}
    </RadioGroup>
  );
}

/* ---------------- Thời gian ---------------- */

const CALENDAR_BOX_HEIGHT = 420;

function dateToIso(date: string): string {
  return `${date}T00:00:00+07:00`;
}

function DatePanel({ filters, today, onApply, onClose }: FilterPanelProps) {
  const { palette } = useJarsUi();
  const [mode, setMode] = useState<"list" | "custom">("list");
  const [from, setFrom] = useState<string | undefined>(filters.from ?? today);
  const [to, setTo] = useState<string | undefined>(filters.to ?? today);
  const [active, setActive] = useState<"from" | "to">("from");
  const [boxWidth, setBoxWidth] = useState(0);

  if (mode === "list") {
    return (
      <RadioGroup label={FILTER_TITLES.date}>
        {DATE_OPTIONS.map((o, i) => (
          <RadioRow
            key={o.value}
            label={o.label}
            hint={dateOptionHint(o.value, today)}
            first={i === 0}
            selected={filters.date === o.value}
            onPress={() => {
              if (o.value === "custom") {
                setMode("custom");
                return;
              }
              onApply({ date: o.value, from: undefined, to: undefined });
              onClose();
            }}
          />
        ))}
      </RadioGroup>
    );
  }

  const error = validateDateRange(from, to);
  const fields = [
    { key: "from", label: "Từ", value: from },
    { key: "to", label: "Đến", value: to },
  ] as const;
  const current = active === "from" ? from : to;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {fields.map((f) => (
          <Pressable
            key={f.key}
            accessibilityRole="button"
            accessibilityLabel={`${f.label}: ${f.value ? shortDate(f.value, true) : "chưa chọn"}`}
            accessibilityState={{ selected: active === f.key }}
            onPress={() => setActive(f.key)}
            style={{
              flex: 1,
              minHeight: dim.touch,
              paddingVertical: 10,
              paddingHorizontal: 12,
              borderRadius: 14,
              borderWidth: 1.5,
              borderColor: active === f.key ? palette.acc : palette.bd,
              backgroundColor: palette.s1,
            }}
          >
            <UiText size={12} weight={700} color="tx3">
              {f.label}
            </UiText>
            <UiText size={18} weight={700}>
              {f.value ? shortDate(f.value, true) : "Chưa chọn"}
            </UiText>
          </Pressable>
        ))}
      </View>
      {error ? <ErrorLine text={error} /> : null}
      <View
        onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width)}
        style={{ height: CALENDAR_BOX_HEIGHT }}
      >
        {boxWidth > 0 ? (
          <CalendarPopover
            key={active}
            anchor={{
              top: CALENDAR_BOX_HEIGHT,
              left: 0,
              width: boxWidth,
              height: 0,
            }}
            bottom={0}
            rootHeight={CALENDAR_BOX_HEIGHT}
            value={dateToIso(current ?? today)}
            nowVnIso={dateToIso(today)}
            onChange={(next) => {
              const picked = next.slice(0, 10);
              if (active === "from") {
                setFrom(picked);
                setActive("to");
              } else {
                setTo(picked);
              }
            }}
            onClose={() => undefined}
          />
        ) : null}
      </View>
      <PrimaryButton
        label="Áp dụng"
        disabled={error !== null || (from === undefined && to === undefined)}
        onPress={() => {
          onApply({ date: "custom", from, to });
          onClose();
        }}
      />
    </View>
  );
}

/* ---------------- Danh mục ---------------- */

function CategoryPanel({
  filters,
  categories,
  usage,
  onApply,
  onClose,
}: FilterPanelProps) {
  const { palette } = useJarsUi();
  const [selected, setSelected] = useState<string[]>(() =>
    pruneCategoriesForType(filters.categoryIds, filters.type, categories),
  );
  const groups = buildCategoryGroups(
    categories,
    usage,
    filters.categoryIds,
    filters.type,
  );
  return (
    <View style={{ gap: 12, flexShrink: 1, minHeight: 0 }}>
      <ScrollColumn
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={{ gap: 10 }}
        bottom={{}}
      >
        {groups.map((g) => (
          <View key={g.type} style={{ gap: 8 }}>
            <UiText
              size={12}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.7}
              accessibilityRole="header"
            >
              {g.label}
            </UiText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {g.options.map((o) => {
                const on = selected.includes(o.id);
                return (
                  <Pressable
                    key={o.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={
                      o.deleted ? `${o.name}, đã xoá` : o.name
                    }
                    accessibilityState={{ checked: on }}
                    onPress={() => setSelected((s) => toggleId(s, o.id))}
                    style={{
                      width: "48.5%",
                      minHeight: 48,
                      paddingHorizontal: 10,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      borderRadius: 14,
                      borderWidth: 1.5,
                      borderColor: on ? palette.acc : palette.bd,
                      backgroundColor: on ? palette.s2 : palette.s1,
                    }}
                  >
                    <CategoryIcon icon={o.icon} color={o.color} size="xs" />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <UiText
                        size={14}
                        weight={700}
                        color={o.deleted ? "tx3" : "tx"}
                        numberOfLines={1}
                      >
                        {o.name}
                      </UiText>
                      {o.deleted ? (
                        <UiText size={11} color="tx3">
                          đã xoá
                        </UiText>
                      ) : null}
                    </View>
                    {on ? <UiIcon name="check" size={18} color="acc" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <UiText size={12} color="tx3">
          Danh mục đã xoá vẫn hiện nếu còn giao dịch (ghi "đã xoá").
        </UiText>
      </ScrollColumn>
      <PrimaryButton
        label={categoryApplyLabel(selected.length)}
        onPress={() => {
          onApply({ categoryIds: selected });
          onClose();
        }}
      />
    </View>
  );
}

/* ---------------- Số tiền ---------------- */

function AmountPanel({ filters, onApply, onClose }: FilterPanelProps) {
  const { palette } = useJarsUi();
  const [minD, setMinD] = useState(amountToDigits(filters.minAmount));
  const [maxD, setMaxD] = useState(amountToDigits(filters.maxAmount));
  const [active, setActive] = useState<"min" | "max">("min");
  const min = digitsToAmount(minD);
  const max = digitsToAmount(maxD);
  const error = validateAmountRange(min, max);
  const value = active === "min" ? minD : maxD;
  const setValue = active === "min" ? setMinD : setMaxD;

  // Web: gõ số bằng bàn phím thật (0–9, Backspace).
  useEffect(() => {
    if (Platform.OS !== "web") return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) {
        setValue((v) => applyKeypadKey(v, e.key as KeypadKey));
      } else if (e.key === "Backspace") {
        setValue((v) => applyKeypadKey(v, "backspace"));
      } else {
        return;
      }
      e.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [setValue]);

  const fields = [
    { key: "min", label: "Từ", value: min },
    { key: "max", label: "Đến", value: max },
  ] as const;
  return (
    <ScrollColumn
      style={{ flexGrow: 0, flexShrink: 1 }}
      contentContainerStyle={{ gap: 12 }}
      bottom={{}}
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        {fields.map((f) => (
          <Pressable
            key={f.key}
            accessibilityRole="button"
            accessibilityLabel={`${f.label}: ${amountFieldText(f.value)}`}
            accessibilityState={{ selected: active === f.key }}
            onPress={() => setActive(f.key)}
            style={{
              flex: 1,
              minHeight: dim.touch,
              paddingVertical: 10,
              paddingHorizontal: 12,
              borderRadius: 14,
              borderWidth: 1.5,
              borderColor:
                error && f.key === active
                  ? palette.err
                  : active === f.key
                    ? palette.acc
                    : palette.bd,
              backgroundColor: palette.s1,
            }}
          >
            <UiText size={12} weight={700} color="tx3">
              {f.label}
            </UiText>
            <UiText size={18} weight={700} numberOfLines={1}>
              {amountFieldText(f.value)}
            </UiText>
          </Pressable>
        ))}
      </View>
      {error ? <ErrorLine text={error} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {AMOUNT_PRESETS.map((p) => (
          <Pressable
            key={p.label}
            accessibilityRole="button"
            accessibilityLabel={p.label}
            onPress={() => {
              setMinD(amountToDigits(p.min));
              setMaxD(amountToDigits(p.max));
            }}
            hitSlop={4}
            style={{
              height: 36,
              paddingHorizontal: 12,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: palette.s1,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiText size={13} weight={700} color="tx2">
              {p.label}
            </UiText>
          </Pressable>
        ))}
      </View>
      <NumericKeypad value={value} onChange={setValue} />
      <PrimaryButton
        label="Áp dụng"
        disabled={error !== null}
        onPress={() => {
          onApply({ minAmount: min, maxAmount: max });
          onClose();
        }}
      />
    </ScrollColumn>
  );
}

/* ---------------- Nội dung theo loại ---------------- */

export function FilterPanel(props: FilterPanelProps) {
  switch (props.kind) {
    case "type":
      return <TypePanel {...props} />;
    case "date":
      return <DatePanel {...props} />;
    case "cat":
      return <CategoryPanel {...props} />;
    case "amount":
      return <AmountPanel {...props} />;
  }
}
