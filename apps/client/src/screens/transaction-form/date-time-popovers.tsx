import { radius, SCRIM } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import {
  type ComponentRef,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  ScrollView,
  View,
  type ViewStyle,
} from "react-native";
import {
  CALENDAR_BUTTON_HEIGHT,
  CALENDAR_CHROME,
  CALENDAR_WEEKDAYS,
  type CalendarAction,
  calendarCanStep,
  calendarReduce,
  calendarTitle,
  calendarTitleIsButton,
  type FieldAnchor,
  fitCalendar,
  fitWheel,
  initialCalendarNav,
  monthGrid,
  monthPickGrid,
  monthViewOf,
  normalizeWheelDeltaPx,
  type PickCell,
  POPOVER_EDGE,
  WHEEL_LOOPS,
  WHEEL_ROW_HEIGHT,
  wheelCenterOffset,
  wheelClampOffset,
  wheelIndexFromOffset,
  wheelRecenterOffset,
  wheelSnapIndexFromGesture,
  wheelTargetOffset,
  wheelValueFromOffset,
  withDay,
  withTime,
  yearPickGrid,
} from "./calendar-logic";
import { parseVnParts, shiftVnDateTime, withDateOf } from "./datetime-logic";

const POPOVER_SHADOW = `0 24px 60px ${SCRIM}`;

function popoverBase(bg: string, border: string, room: number): ViewStyle {
  return {
    position: "absolute",
    padding: 12,
    borderRadius: radius.xl,
    backgroundColor: bg,
    borderWidth: 1,
    borderColor: border,
    maxHeight: room,
    overflow: "hidden",
    boxShadow: POPOVER_SHADOW,
    elevation: 12,
  };
}

function MonthButton({
  dir,
  label,
  disabled,
  onPress,
}: {
  dir: -1 | 1;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <UiIcon
        name={dir === -1 ? "chevron_left" : "chevron_right"}
        size={22}
        color="tx"
      />
    </Pressable>
  );
}

/** Lưới ngày: chỉ cuộn khi màn cực thấp, bình thường là View thường. */
function GridBox({
  scrolls,
  maxHeight,
  height,
  children,
}: {
  scrolls: boolean;
  maxHeight: number;
  height: number;
  children: ReactNode;
}) {
  if (!scrolls) {
    return <View style={{ gap: 2, minHeight: height }}>{children}</View>;
  }
  return (
    <ScrollView
      style={{ flexGrow: 0, flexShrink: 1, maxHeight }}
      contentContainerStyle={{ gap: 2 }}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
    >
      {children}
    </ScrollView>
  );
}

const GRID_GAP = 2;
const PICK_GAP = 6;
const DOW_ROW_HEIGHT = 15;

/** Lưới 12 ô tháng / năm (3 cột × 4 hàng), lấp đầy đúng chiều cao vùng lưới ngày. */
function PickGrid({
  cells,
  height,
  accessibilityPrefix,
  onPick,
}: {
  cells: PickCell[];
  height: number;
  accessibilityPrefix: string;
  onPick: (value: number) => void;
}) {
  const { palette } = useJarsUi();
  const rowH = Math.floor((height - PICK_GAP * 3) / 4);
  const rows = [0, 1, 2, 3].map((r) => cells.slice(r * 3, r * 3 + 3));
  return (
    <View style={{ height, gap: PICK_GAP }}>
      {rows.map((row) => (
        <View
          key={row.map((c) => c.value).join("-")}
          style={{ flexDirection: "row", gap: PICK_GAP }}
        >
          {row.map((c) => (
            <Pressable
              key={c.value}
              accessibilityRole="button"
              accessibilityLabel={`${accessibilityPrefix} ${c.value}`}
              accessibilityState={{
                selected: c.selected,
                disabled: c.disabled,
              }}
              disabled={c.disabled}
              onPress={() => onPick(c.value)}
              style={{
                flex: 1,
                height: rowH,
                borderRadius: radius.md,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.selected ? palette.acc : "transparent",
                opacity: c.disabled ? 0.5 : 1,
              }}
            >
              <UiText
                size={15}
                weight={700}
                color={c.selected ? "accTx" : c.today ? "acc" : "tx"}
              >
                {c.label}
              </UiText>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * Lịch 3 tầng: ngày (tuần bắt đầu T2, ngày tương lai mờ) → bấm tiêu đề → tháng → bấm tiêu đề → năm.
 * Chiều cao cố định theo tầng ngày (6 hàng) nên popover không nhảy giữa các tầng.
 * Chọn ngày thì đóng và giữ nguyên giờ.
 */
export function CalendarPopover({
  anchor,
  bottom,
  rootHeight,
  value,
  nowVnIso,
  onChange,
  onClose,
}: {
  anchor: FieldAnchor;
  bottom: number;
  rootHeight: number;
  value: string;
  nowVnIso: string;
  onChange: (next: string) => void;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const [nav, setNav] = useState(() => initialCalendarNav(monthViewOf(value)));
  const view = { year: nav.year, month: nav.month };
  const fit = fitCalendar(anchor.top, rootHeight, 6);
  const gridHeight = 6 * fit.dayRowHeight + 5 * GRID_GAP;
  const bodyHeight = DOW_ROW_HEIGHT + 6 + gridHeight;
  const cells = monthGrid(view, value, nowVnIso);
  const weeks = cells.length / 7;
  const rows = Array.from({ length: weeks }, (_, w) =>
    cells.slice(w * 7, w * 7 + 7),
  );
  const act = (a: CalendarAction) => setNav((n) => calendarReduce(n, a));
  const stepLabel =
    nav.level === "day" ? "tháng" : nav.level === "month" ? "năm" : "12 năm";

  const pickDay = (day: number) => {
    onChange(withDay(value, view.year, view.month, day));
    onClose();
  };
  const pickIso = (iso: string) => {
    onChange(withDateOf(value, iso));
    onClose();
  };

  return (
    <View
      role="dialog"
      accessibilityViewIsModal
      aria-label="Chọn ngày"
      style={{
        ...popoverBase(palette.s2, palette.bd, fit.maxHeight),
        left: anchor.left,
        width: anchor.width,
        ...(fit.placement === "above" ? { bottom } : { top: POPOVER_EDGE }),
        gap: 6,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <MonthButton
          dir={-1}
          label={`${stepLabel} trước`}
          disabled={!calendarCanStep(nav, -1)}
          onPress={() => act({ type: "prev" })}
        />
        {calendarTitleIsButton(nav) ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${calendarTitle(nav)}. Bấm để chọn ${nav.level === "day" ? "tháng" : "năm"}`}
            onPress={() => act({ type: "title" })}
            style={{
              minHeight: 44,
              paddingHorizontal: 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 2,
            }}
          >
            <UiText size={16} weight={700}>
              {calendarTitle(nav)}
            </UiText>
            <UiIcon name="arrow_drop_down" size={22} color="tx2" />
          </Pressable>
        ) : (
          <UiText size={16} weight={700} accessibilityRole="header">
            {calendarTitle(nav)}
          </UiText>
        )}
        <MonthButton
          dir={1}
          label={`${stepLabel} sau`}
          disabled={!calendarCanStep(nav, 1)}
          onPress={() => act({ type: "next" })}
        />
      </View>
      <View style={{ height: bodyHeight }}>
        {nav.level === "day" ? (
          <View style={{ gap: 6 }}>
            <View
              style={{ flexDirection: "row", gap: 2, height: DOW_ROW_HEIGHT }}
            >
              {CALENDAR_WEEKDAYS.map((w) => (
                <View key={w} style={{ flex: 1, alignItems: "center" }}>
                  <UiText size={11} weight={700} color="tx3">
                    {w}
                  </UiText>
                </View>
              ))}
            </View>
            <GridBox
              scrolls={fit.gridScrolls}
              maxHeight={Math.max(0, fit.maxHeight - CALENDAR_CHROME)}
              height={gridHeight}
            >
              {rows.map((row) => (
                <View
                  key={`${view.year}-${view.month}-${row.map((c) => c.day ?? "x").join("")}`}
                  style={{ flexDirection: "row", gap: GRID_GAP }}
                >
                  {row.map((c, i) =>
                    c.day === null ? (
                      <View
                        // biome-ignore lint/suspicious/noArrayIndexKey: ô trống đệm đầu/cuối tuần không có định danh
                        key={`blank-${i}`}
                        style={{ flex: 1, height: fit.dayRowHeight }}
                      />
                    ) : (
                      <Pressable
                        key={c.day}
                        accessibilityRole="button"
                        accessibilityLabel={`${c.day} tháng ${view.month}`}
                        accessibilityState={{ selected: c.selected }}
                        onPress={() => pickDay(c.day as number)}
                        style={{
                          flex: 1,
                          height: fit.dayRowHeight,
                          borderRadius: 10,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: c.selected
                            ? palette.acc
                            : "transparent",
                        }}
                      >
                        <UiText
                          size={14}
                          weight={700}
                          color={c.selected ? "accTx" : c.today ? "acc" : "tx"}
                        >
                          {String(c.day)}
                        </UiText>
                      </Pressable>
                    ),
                  )}
                </View>
              ))}
            </GridBox>
          </View>
        ) : nav.level === "month" ? (
          <PickGrid
            cells={monthPickGrid(nav.year, value, nowVnIso)}
            height={bodyHeight}
            accessibilityPrefix="Tháng"
            onPick={(month) => act({ type: "pickMonth", month })}
          />
        ) : (
          <PickGrid
            cells={yearPickGrid(nav.yearStart, value, nowVnIso)}
            height={bodyHeight}
            accessibilityPrefix="Năm"
            onPick={(year) => act({ type: "pickYear", year })}
          />
        )}
      </View>
      <View style={{ flexDirection: "row", gap: 8, paddingTop: 4 }}>
        {[
          { label: "Hôm nay", iso: nowVnIso },
          { label: "Hôm qua", iso: shiftVnDateTime(nowVnIso, { days: -1 }) },
        ].map((b) => (
          <Pressable
            key={b.label}
            accessibilityRole="button"
            accessibilityLabel={b.label}
            onPress={() => pickIso(b.iso)}
            style={({ pressed }) => ({
              flex: 1,
              height: CALENDAR_BUTTON_HEIGHT,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: pressed ? palette.s3 : palette.s1,
              alignItems: "center",
              justifyContent: "center",
            })}
          >
            <UiText size={14} weight={700}>
              {b.label}
            </UiText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const IS_WEB = Platform.OS === "web";
// Thuộc tính CSS chỉ có trên web (react-native-web chuyển thẳng xuống DOM).
const WEB_WHEEL_SCROLL = {
  overscrollBehavior: "contain",
} as unknown as ViewStyle;

function indexRange(count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(i);
  return out;
}

function twoDigits(n: number): string {
  return String(n).padStart(2, "0");
}

/** Dải mờ dần ở hai mép cột cuộn (thay cho mask-image, chạy được cả native). */
function fadeBands(pad: number): { h: number; o: number }[] {
  if (pad >= WHEEL_ROW_HEIGHT * 2) {
    return [
      { h: WHEEL_ROW_HEIGHT, o: 0.85 },
      { h: pad - WHEEL_ROW_HEIGHT, o: 0.35 },
    ];
  }
  return [{ h: pad, o: 0.65 }];
}

function Wheel({
  label,
  count,
  value,
  rows,
  onChange,
}: {
  label: string;
  count: number;
  value: number;
  rows: 3 | 5;
  onChange: (v: number) => void;
}) {
  const { palette } = useJarsUi();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [centerValue, setCenterValue] = useState(value);
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const target = useRef<number | null>(null);
  const targetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wheelGestureStart = useRef<number | null>(null);
  const wheelActive = useRef(false);
  const offsetRef = useRef(wheelCenterOffset(value, count));
  const touching = useRef(false);
  const momentumActive = useRef(false);
  const wheelHeight = rows * WHEEL_ROW_HEIGHT;
  const pad = ((rows - 1) / 2) * WHEEL_ROW_HEIGHT;

  const scrollToOffset = useCallback((y: number, animated: boolean) => {
    offsetRef.current = y;
    scrollRef.current?.scrollTo({ y, animated });
  }, []);

  // Định vị ban đầu + đồng bộ lại khi `value` đổi từ bên ngoài (vd gõ TextInput).
  useEffect(() => {
    setCenterValue(value);
    const currentShown = wheelValueFromOffset(offsetRef.current, count);
    if (currentShown === value && wheelCenterOffset(value, count) >= 0) {
      // Nếu đang ở đúng hàng đó rồi thì chỉ đảm bảo lần mount đầu nhảy về vòng giữa.
      if (offsetRef.current !== wheelCenterOffset(value, count)) {
        const recenter = wheelRecenterOffset(offsetRef.current, count);
        if (recenter !== null && !wheelActive.current && !touching.current) {
          scrollToOffset(recenter, false);
        }
      }
      return;
    }
    const y = wheelCenterOffset(value, count);
    const t = setTimeout(() => {
      scrollToOffset(y, false);
    }, 0);
    return () => clearTimeout(t);
  }, [count, value, scrollToOffset]);

  useEffect(() => {
    return () => {
      if (targetTimer.current) clearTimeout(targetTimer.current);
      if (settleTimer.current) clearTimeout(settleTimer.current);
    };
  }, []);

  const commitSnappedIndex = (idx: number, animateSnap: boolean) => {
    const snappedOffset = idx * WHEEL_ROW_HEIGHT;
    const v = wheelValueFromOffset(snappedOffset, count);
    const midOffset =
      wheelRecenterOffset(snappedOffset, count) ?? snappedOffset;

    if (animateSnap && Math.abs(snappedOffset - offsetRef.current) > 0.5) {
      scrollToOffset(snappedOffset, true);
      if (midOffset !== snappedOffset) {
        if (settleTimer.current) clearTimeout(settleTimer.current);
        settleTimer.current = setTimeout(() => {
          scrollToOffset(midOffset, false);
        }, 120);
      }
    } else if (midOffset !== offsetRef.current) {
      scrollToOffset(midOffset, false);
    }

    target.current = null;
    setCenterValue(v);
    if (v !== valueRef.current) onChangeRef.current(v);
  };

  const settle = (animateSnap = true) => {
    if (touching.current || momentumActive.current) return;
    const idx = wheelIndexFromOffset(offsetRef.current, count);
    commitSnappedIndex(idx, animateSnap);
  };

  const scheduleSettle = (delayMs = 140) => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => settle(true), delayMs);
  };

  // Trên web: xử lý sự kiện lăn chuột/trackpad trực tiếp để không bị CSS snap nuốt nấc nhỏ
  // và không cuộn lây ra khung ngoài.
  useEffect(() => {
    if (!IS_WEB) return;
    const node = scrollRef.current as unknown as {
      addEventListener?: (
        type: string,
        fn: (ev: WheelEvent) => void,
        opts?: AddEventListenerOptions,
      ) => void;
      removeEventListener?: (
        type: string,
        fn: (ev: WheelEvent) => void,
        opts?: AddEventListenerOptions,
      ) => void;
      scrollTop?: number;
    } | null;
    if (!node?.addEventListener || !node?.removeEventListener) return;

    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      ev.stopPropagation();

      if (wheelGestureStart.current === null) {
        wheelGestureStart.current = offsetRef.current;
      }
      wheelActive.current = true;
      target.current = null;

      const deltaPx = normalizeWheelDeltaPx(
        ev.deltaY,
        ev.deltaMode,
        WHEEL_ROW_HEIGHT,
        wheelHeight,
      );
      const next = wheelClampOffset(offsetRef.current + deltaPx, count);
      offsetRef.current = next;
      if (typeof node.scrollTop === "number") {
        node.scrollTop = next;
      } else {
        scrollRef.current?.scrollTo({ y: next, animated: false });
      }
      const previewVal = wheelValueFromOffset(next, count);
      setCenterValue(previewVal);

      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => {
        const startY = wheelGestureStart.current ?? offsetRef.current;
        wheelGestureStart.current = null;
        wheelActive.current = false;
        const idx = wheelSnapIndexFromGesture(startY, offsetRef.current, count);
        commitSnappedIndex(idx, true);
      }, 140);
    };

    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener?.("wheel", onWheel);
  });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    offsetRef.current = y;
    const v = wheelValueFromOffset(y, count);
    setCenterValue(v);

    if (wheelActive.current) return;

    if (target.current !== null) {
      if (v === target.current) {
        target.current = null;
        scheduleSettle(100);
      }
      return;
    }
    scheduleSettle(140);
  };

  const pick = (v: number) => {
    if (v === valueRef.current) {
      target.current = null;
      return;
    }
    target.current = v;
    if (targetTimer.current) clearTimeout(targetTimer.current);
    targetTimer.current = setTimeout(() => {
      target.current = null;
    }, 700);
    const nextY = wheelTargetOffset(offsetRef.current, v, count);
    scrollRef.current?.scrollTo({ y: nextY, animated: true });
    setCenterValue(v);
    onChangeRef.current(v);
  };

  return (
    <View
      style={{ flex: 1, height: wheelHeight, overflow: "hidden" }}
      accessibilityLabel={label}
    >
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          touching.current = true;
          if (settleTimer.current) clearTimeout(settleTimer.current);
        }}
        onScrollEndDrag={() => {
          touching.current = false;
          scheduleSettle(140);
        }}
        onMomentumScrollBegin={() => {
          momentumActive.current = true;
          if (settleTimer.current) clearTimeout(settleTimer.current);
        }}
        onMomentumScrollEnd={() => {
          touching.current = false;
          momentumActive.current = false;
          settle(false);
        }}
        nestedScrollEnabled
        style={
          IS_WEB
            ? [
                { height: wheelHeight, flexGrow: 0, minHeight: 0 },
                WEB_WHEEL_SCROLL,
              ]
            : { height: wheelHeight, flexGrow: 0, minHeight: 0 }
        }
        {...(IS_WEB
          ? null
          : {
              snapToInterval: WHEEL_ROW_HEIGHT,
              decelerationRate: "fast" as const,
            })}
      >
        <View style={{ height: pad }} />
        {indexRange(count * WHEEL_LOOPS).map((idx) => {
          const v = idx % count;
          const raw = Math.abs(v - centerValue);
          const dist = Math.min(raw, count - raw);
          return (
            <Pressable
              key={idx}
              role="option"
              aria-selected={v === centerValue}
              accessibilityLabel={`${label} ${twoDigits(v)}`}
              onPress={() => pick(v)}
              style={{
                height: WHEEL_ROW_HEIGHT,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UiText
                size={v === centerValue ? 22 : 17}
                lineHeight={28}
                weight={700}
                color={v === centerValue ? "tx" : dist === 1 ? "tx2" : "tx3"}
              >
                {twoDigits(v)}
              </UiText>
            </Pressable>
          );
        })}
        <View style={{ height: pad }} />
      </ScrollView>
      {(["top", "bottom"] as const).map((edge) => {
        let offset = 0;
        return fadeBands(pad).map((b) => {
          const o = offset;
          offset += b.h;
          return (
            <View
              key={`${edge}-${b.h}-${b.o}`}
              pointerEvents="none"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                height: b.h,
                ...(edge === "top" ? { top: o } : { bottom: o }),
                backgroundColor: palette.s2,
                opacity: b.o,
              }}
            />
          );
        });
      })}
    </View>
  );
}

/** Giờ: 2 cột cuộn thật (00–23 và 00–59, bước 1), snap vào giữa. Không có nút Bây giờ / Xong. */
export function TimePopover({
  anchor,
  bottom,
  rootHeight,
  value,
  onChange,
  onInteractStart,
}: {
  anchor: FieldAnchor;
  bottom: number;
  rootHeight: number;
  value: string;
  onChange: (next: string) => void;
  onInteractStart?: (() => void) | undefined;
}) {
  const { palette } = useJarsUi();
  const p = parseVnParts(value);
  const fit = fitWheel(anchor.top, rootHeight);
  const width = Math.min(200, anchor.width);
  return (
    <View
      role="dialog"
      accessibilityViewIsModal
      aria-label="Chọn giờ"
      onTouchStart={onInteractStart}
      {...(IS_WEB ? { onMouseDown: onInteractStart } : null)}
      style={{
        ...popoverBase(palette.s2, palette.bd, fit.maxHeight),
        left: anchor.left + anchor.width - width,
        width,
        ...(fit.placement === "above" ? { bottom } : { top: POPOVER_EDGE }),
        gap: 10,
      }}
    >
      <View style={{ flexDirection: "row" }}>
        {["Giờ", "Phút"].map((l) => (
          <View key={l} style={{ flex: 1, alignItems: "center" }}>
            <UiText size={12} weight={700} color="tx3">
              {l}
            </UiText>
          </View>
        ))}
      </View>
      <View
        style={{
          flexDirection: "row",
          gap: 6,
          height: fit.wheelRows * WHEEL_ROW_HEIGHT,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: ((fit.wheelRows - 1) / 2) * WHEEL_ROW_HEIGHT,
            height: WHEEL_ROW_HEIGHT,
            borderRadius: radius.md,
            backgroundColor: palette.s3,
          }}
        />
        <Wheel
          label="Giờ"
          count={24}
          value={p.hour}
          rows={fit.wheelRows}
          onChange={(h) => onChange(withTime(value, h, p.minute))}
        />
        <Wheel
          label="Phút"
          count={60}
          value={p.minute}
          rows={fit.wheelRows}
          onChange={(m) => onChange(withTime(value, p.hour, m))}
        />
      </View>
    </View>
  );
}
