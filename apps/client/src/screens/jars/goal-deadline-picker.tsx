import { radius, spacing } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  CALENDAR_WEEKDAYS,
  type CalendarNav,
  calendarCanStep,
  calendarReduce,
  calendarTitle,
  calendarTitleIsButton,
  initialCalendarNav,
  monthPickGrid,
  monthViewOf,
  yearPickGrid,
} from "../transaction-form/calendar-logic";
import {
  buildGoalDayGrid,
  formatPickedYmdToDmy,
  parseGoalDateOrToday,
  toVnIsoMidday,
} from "./goal-deadline-picker-logic";
import { tint } from "./jar-shared";

interface GoalDeadlinePickerProps {
  valueDmy: string;
  today: string;
  onChangeDmy: (dmy: string) => void;
}

/** Chọn ngày hạn mục tiêu bằng lưới lịch (T2–CN, hỗ trợ đổi tháng/năm). */
export function GoalDeadlinePicker({
  valueDmy,
  today,
  onChangeDmy,
}: GoalDeadlinePickerProps) {
  const { palette } = useJarsUi();
  const [open, setOpen] = useState(false);
  const selectedYmd = parseGoalDateOrToday(valueDmy, today);
  const selectedIso = toVnIsoMidday(selectedYmd);
  const todayIso = toVnIsoMidday(today);
  const [nav, setNav] = useState<CalendarNav>(() =>
    initialCalendarNav(monthViewOf(selectedIso)),
  );

  useEffect(() => {
    if (!open) {
      setNav(initialCalendarNav(monthViewOf(selectedIso)));
    }
  }, [open, selectedIso]);

  const canPrev = calendarCanStep(nav, -1);
  const canNext = calendarCanStep(nav, 1);
  const dayRows = buildGoalDayGrid(nav, selectedYmd, today);
  const monthCells = monthPickGrid(nav.year, selectedIso, todayIso);
  const yearCells = yearPickGrid(nav.yearStart, selectedIso, todayIso);

  return (
    <View style={{ gap: 6 }}>
      <UiText size={13} weight={700} color="tx2">
        Hoặc chọn ngày hạn
      </UiText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Chọn ngày hạn, đang chọn ${valueDmy || "chưa có"}`}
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
        <UiIcon name="calendar_today" size={18} color="tx3" />
        <UiText
          size={15}
          weight={600}
          style={{ flex: 1, fontVariant: ["tabular-nums"] }}
        >
          {valueDmy || "dd/mm/yyyy"}
        </UiText>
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
              gap: spacing[2],
            }}
          >
            <NavChevron
              icon="chevron_left"
              label="Tháng trước"
              disabled={!canPrev}
              onPress={() => setNav((n) => calendarReduce(n, { type: "prev" }))}
            />
            <Pressable
              accessibilityRole="button"
              disabled={!calendarTitleIsButton(nav)}
              onPress={() =>
                setNav((n) => calendarReduce(n, { type: "title" }))
              }
              style={({ pressed }) => ({
                paddingHorizontal: spacing[3],
                paddingVertical: spacing[1],
                borderRadius: radius.md,
                backgroundColor: pressed ? palette.s3 : "transparent",
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              })}
            >
              <UiText size={14} weight={700}>
                {calendarTitle(nav)}
              </UiText>
              {calendarTitleIsButton(nav) ? (
                <UiIcon name="arrow_drop_down" size={18} color="tx3" />
              ) : null}
            </Pressable>
            <NavChevron
              icon="chevron_right"
              label="Tháng sau"
              disabled={!canNext}
              onPress={() => setNav((n) => calendarReduce(n, { type: "next" }))}
            />
          </View>

          {nav.level === "day" ? (
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: "row", gap: 4 }}>
                {CALENDAR_WEEKDAYS.map((w) => (
                  <View key={w} style={{ flex: 1, alignItems: "center" }}>
                    <UiText size={11} weight={700} color="tx3">
                      {w}
                    </UiText>
                  </View>
                ))}
              </View>
              {dayRows.map((row) => {
                const firstDay = row.find((c) => c.day !== null)?.day ?? 0;
                return (
                  <View
                    key={`week-${firstDay}`}
                    style={{ flexDirection: "row", gap: 4 }}
                  >
                    {row.map((cell) =>
                      cell.day === null ? (
                        <View key={cell.key} style={{ flex: 1, height: 36 }} />
                      ) : (
                        <Pressable
                          key={cell.day}
                          accessibilityRole="button"
                          accessibilityLabel={`Ngày ${cell.day} tháng ${nav.month} năm ${nav.year}`}
                          accessibilityState={{ selected: cell.selected }}
                          onPress={() => {
                            if (cell.day === null) return;
                            onChangeDmy(
                              formatPickedYmdToDmy(
                                nav.year,
                                nav.month,
                                cell.day,
                              ),
                            );
                            setOpen(false);
                          }}
                          style={({ pressed }) => ({
                            flex: 1,
                            height: 36,
                            borderRadius: 10,
                            alignItems: "center",
                            justifyContent: "center",
                            borderWidth: cell.today && !cell.selected ? 1 : 0,
                            borderColor: tint(palette.acc, 0.55),
                            backgroundColor: cell.selected
                              ? palette.acc
                              : pressed
                                ? palette.s3
                                : "transparent",
                          })}
                        >
                          <UiText
                            size={13}
                            weight={700}
                            color={cell.selected ? "accTx" : "tx"}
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
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {(nav.level === "month" ? monthCells : yearCells).map((cell) => (
                <Pressable
                  key={cell.value}
                  accessibilityRole="button"
                  disabled={cell.disabled}
                  onPress={() =>
                    setNav((n) =>
                      calendarReduce(
                        n,
                        nav.level === "month"
                          ? { type: "pickMonth", month: cell.value }
                          : { type: "pickYear", year: cell.value },
                      ),
                    )
                  }
                  style={({ pressed }) => ({
                    width: "23%",
                    flexGrow: 1,
                    height: 40,
                    borderRadius: 10,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: cell.disabled ? 0.35 : 1,
                    borderWidth: cell.today && !cell.selected ? 1 : 0,
                    borderColor: tint(palette.acc, 0.55),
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
          )}
        </View>
      ) : null}
    </View>
  );
}

interface NavChevronProps {
  icon: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
}

function NavChevron({ icon, label, disabled, onPress }: NavChevronProps) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.35 : 1,
        backgroundColor: pressed ? palette.s3 : palette.s1,
      })}
    >
      <UiIcon name={icon} size={18} color="tx" />
    </Pressable>
  );
}
