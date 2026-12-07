import { radius, spacing } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { buildBillDueDayRows } from "./bill-date-picker-logic";
import { BILL_FORM_COPY } from "./jar-bill-form-logic";

const DUE_DAY_ROWS = buildBillDueDayRows();

/** Ô bấm chọn ngày chi (1–31) nằm cạnh ô số tiền. */
export function BillDueDayTrigger({
  dueDay,
  open,
  onToggle,
}: {
  dueDay: string;
  open: boolean;
  onToggle: () => void;
}) {
  const { palette } = useJarsUi();
  const numeric = Number(dueDay);
  const valid = Number.isInteger(numeric) && numeric >= 1 && numeric <= 31;

  return (
    <View style={{ flex: 1, gap: 6 }}>
      <UiText size={13} weight={700} color="tx2">
        {BILL_FORM_COPY.dueDayLabel}
      </UiText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Chọn ngày chi, đang chọn ${valid ? `Ngày ${numeric}` : "chưa chọn"}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: 12,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: open ? palette.acc : palette.bd,
          backgroundColor: pressed ? palette.s3 : palette.s2,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        })}
      >
        <UiText
          size={15}
          weight={600}
          color={valid ? "tx" : "tx3"}
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {valid ? `Ngày ${numeric}` : BILL_FORM_COPY.dueDayPlaceholder}
        </UiText>
        <UiIcon
          name={open ? "expand_less" : "expand_more"}
          size={18}
          color="tx3"
        />
      </Pressable>
    </View>
  );
}

/** Lưới 7 cột chọn ngày chi 1–31. */
export function BillDueDayGrid({
  dueDay,
  onSelect,
}: {
  dueDay: string;
  onSelect: (day: string) => void;
}) {
  const { palette } = useJarsUi();
  const selected = Number(dueDay);

  return (
    <View
      style={{
        padding: spacing[3],
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: palette.bd,
        backgroundColor: palette.s2,
        gap: 4,
      }}
    >
      {DUE_DAY_ROWS.map((row) => {
        const rowKey = row.find((c) => c.day !== null)?.day ?? 0;
        return (
          <View key={`row-${rowKey}`} style={{ flexDirection: "row", gap: 4 }}>
            {row.map((cell) =>
              cell.day === null ? (
                <View key={cell.key} style={{ flex: 1, height: 36 }} />
              ) : (
                <Pressable
                  key={cell.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Ngày ${cell.day}`}
                  accessibilityState={{ selected: selected === cell.day }}
                  onPress={() => {
                    if (cell.day !== null) onSelect(String(cell.day));
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    height: 36,
                    borderRadius: 10,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor:
                      selected === cell.day
                        ? palette.acc
                        : pressed
                          ? palette.s3
                          : palette.s1,
                  })}
                >
                  <UiText
                    size={13}
                    weight={700}
                    color={selected === cell.day ? "accTx" : "tx"}
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {String(cell.day)}
                  </UiText>
                </Pressable>
              ),
            )}
          </View>
        );
      })}
    </View>
  );
}
