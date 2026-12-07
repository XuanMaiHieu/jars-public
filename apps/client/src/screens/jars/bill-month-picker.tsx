import { radius, spacing } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  buildBillMonthGrid,
  canPrevBillYear,
  formatMonthDisplay,
  parseYearMonth,
} from "./bill-date-picker-logic";
import { BILL_FORM_COPY } from "./jar-bill-form-logic";

interface BillMonthPickerProps {
  value: string;
  minMonth: string;
  onChange: (ym: string) => void;
}

/** Bộ chọn tháng kết thúc khoản cố định bằng lưới 4×3 (`T1`–`T12`). */
export function BillMonthPicker({
  value,
  minMonth,
  onChange,
}: BillMonthPickerProps) {
  const { palette } = useJarsUi();
  const [open, setOpen] = useState(false);
  const initialYear =
    parseYearMonth(value)?.year ??
    parseYearMonth(minMonth)?.year ??
    new Date().getFullYear();
  const [year, setYear] = useState(initialYear);

  useEffect(() => {
    if (!open) {
      setYear(
        parseYearMonth(value)?.year ??
          parseYearMonth(minMonth)?.year ??
          new Date().getFullYear(),
      );
    }
  }, [open, value, minMonth]);

  const cells = buildBillMonthGrid(year, value, minMonth);
  const canPrev = canPrevBillYear(year, minMonth);
  const hasValue = Boolean(parseYearMonth(value));

  return (
    <View style={{ gap: 6 }}>
      <UiText size={13} weight={700} color="tx2">
        {BILL_FORM_COPY.endMonthLabel}
      </UiText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Chọn tháng kết thúc, đang chọn ${formatMonthDisplay(value)}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((prev) => !prev)}
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: open ? palette.acc : palette.bd,
          backgroundColor: pressed ? palette.s3 : palette.s2,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        })}
      >
        <UiIcon name="calendar_month" size={18} color="tx3" />
        <UiText
          size={15}
          weight={600}
          color={hasValue ? "tx" : "tx3"}
          style={{ flex: 1 }}
        >
          {hasValue ? formatMonthDisplay(value) : "Lặp mãi · không giới hạn"}
        </UiText>
        {hasValue ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Bỏ tháng kết thúc"
            onPress={(e) => {
              e.stopPropagation();
              onChange("");
              setOpen(false);
            }}
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: palette.s3,
            }}
          >
            <UiIcon name="close" size={14} color="tx2" />
          </Pressable>
        ) : null}
        <UiIcon
          name={open ? "expand_less" : "expand_more"}
          size={20}
          color="tx3"
        />
      </Pressable>

      {open ? (
        <View
          style={{
            padding: spacing[3],
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: palette.s2,
            gap: spacing[2],
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Năm trước"
              disabled={!canPrev}
              onPress={() => setYear((y) => y - 1)}
              style={({ pressed }) => ({
                width: 34,
                height: 34,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                opacity: canPrev ? 1 : 0.35,
                backgroundColor: pressed ? palette.s3 : palette.s1,
              })}
            >
              <UiIcon name="chevron_left" size={18} color="tx" />
            </Pressable>
            <UiText size={14} weight={700}>
              {String(year)}
            </UiText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Năm sau"
              onPress={() => setYear((y) => y + 1)}
              style={({ pressed }) => ({
                width: 34,
                height: 34,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: pressed ? palette.s3 : palette.s1,
              })}
            >
              <UiIcon name="chevron_right" size={18} color="tx" />
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {cells.map((cell) => (
              <Pressable
                key={cell.ym}
                accessibilityRole="button"
                accessibilityLabel={`Tháng ${cell.month} năm ${year}`}
                accessibilityState={{ selected: cell.selected }}
                disabled={cell.disabled}
                onPress={() => {
                  onChange(cell.ym);
                  setOpen(false);
                }}
                style={({ pressed }) => ({
                  width: "23%",
                  flexGrow: 1,
                  height: 40,
                  borderRadius: 10,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: cell.disabled ? 0.35 : 1,
                  backgroundColor: cell.selected
                    ? palette.acc
                    : pressed
                      ? palette.s3
                      : palette.s1,
                })}
              >
                <UiText
                  size={13}
                  weight={700}
                  color={cell.selected ? "accTx" : "tx"}
                >
                  {cell.label}
                </UiText>
              </Pressable>
            ))}
          </View>

          {hasValue ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onChange("");
                setOpen(false);
              }}
              style={({ pressed }) => ({
                minHeight: 36,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: pressed ? palette.s3 : palette.s1,
              })}
            >
              <UiText size={12} weight={700} color="tx2">
                Lặp mãi (bỏ tháng kết thúc)
              </UiText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
