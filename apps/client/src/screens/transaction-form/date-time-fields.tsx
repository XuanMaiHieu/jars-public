import { breakpoints, radius, SCRIM } from "@jars/ui";
import { dim, Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import {
  type ComponentRef,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Platform,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import {
  commitTimeInput,
  type FieldAnchor,
  formatDateChip,
  formatTimeChip,
  shouldAutoFocusTimeInput,
} from "./calendar-logic";
import { CalendarPopover, TimePopover } from "./date-time-popovers";

export type PickerKind = "date" | "time";

/** Kiểu tham chiếu tới `View` (RN mới: `View` là function component). */
export type ViewRef = ComponentRef<typeof View>;

interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function measureWindow(
  ref: RefObject<ViewRef | null>,
): Promise<WindowRect | null> {
  return new Promise((resolve) => {
    const node = ref.current;
    if (!node) return resolve(null);
    node.measureInWindow((x, y, width, height) =>
      resolve({ x, y, width, height }),
    );
  });
}

function Chip({
  kind,
  label,
  active,
  hidden,
  flex,
  onPress,
}: {
  kind: PickerKind;
  label: string;
  active: boolean;
  hidden?: boolean;
  flex: number;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={kind === "date" ? "Chọn ngày" : "Chọn giờ"}
      accessibilityState={{ expanded: active }}
      aria-haspopup="dialog"
      onPress={onPress}
      style={{
        flex,
        minWidth: 0,
        height: 48,
        borderRadius: radius.button,
        borderWidth: active ? 2 : 1,
        borderColor: active ? palette.acc : palette.bd,
        backgroundColor: palette.s1,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: active ? 11 : 12,
        opacity: hidden ? 0 : 1,
      }}
    >
      <UiIcon
        name={kind === "date" ? "calendar_month" : "schedule"}
        size={20}
        color="acc"
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={15} weight={700} numberOfLines={1}>
          {label}
        </UiText>
      </View>
      <UiIcon
        name={active ? "expand_less" : "expand_more"}
        size={20}
        color="tx3"
      />
    </Pressable>
  );
}

function TimeInputChip({
  value,
  hidden,
  flex,
  draft,
  onChangeDraft,
  onSubmitAndClose,
  onBlurInput,
  onToggleClose,
  autoFocus,
}: {
  value: string;
  hidden?: boolean;
  flex: number;
  draft: string;
  onChangeDraft: (text: string) => void;
  onSubmitAndClose: () => void;
  onBlurInput: () => void;
  onToggleClose: () => void;
  autoFocus: boolean;
}) {
  const { palette, familyFor } = useJarsUi();
  const family = familyFor(700);
  return (
    <View
      style={{
        flex,
        minWidth: 0,
        height: 48,
        borderRadius: radius.button,
        borderWidth: 2,
        borderColor: palette.acc,
        backgroundColor: palette.s1,
        flexDirection: "row",
        alignItems: "center",
        paddingLeft: 11,
        opacity: hidden ? 0 : 1,
      }}
    >
      <UiIcon name="schedule" size={20} color="acc" />
      <TextInput
        accessibilityLabel="Nhập giờ"
        value={draft}
        placeholder={formatTimeChip(value)}
        placeholderTextColor={palette.tx3}
        inputMode="numeric"
        keyboardType={
          Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric"
        }
        returnKeyType="done"
        autoFocus={autoFocus}
        selectTextOnFocus
        maxLength={5}
        onChangeText={onChangeDraft}
        onSubmitEditing={onSubmitAndClose}
        onBlur={onBlurInput}
        style={{
          flex: 1,
          minWidth: 0,
          height: 44,
          paddingHorizontal: 8,
          color: palette.tx,
          fontSize: 16,
          fontWeight: "700",
          ...(family ? { fontFamily: family } : null),
          ...(Platform.OS === "web"
            ? ({ outlineStyle: "none" } as unknown as Record<string, unknown>)
            : null),
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng chọn giờ"
        onPress={onToggleClose}
        style={{
          width: dim.touch,
          height: dim.touch,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiIcon name="expand_less" size={20} color="tx3" />
      </Pressable>
    </View>
  );
}

/** Hàng 2 ô Ngày | Giờ (Ngày rộng hơn 1.45 lần). */
function ChipRow({
  value,
  nowVnIso,
  active,
  onDate,
  onTime,
  timeEdit,
}: {
  value: string;
  nowVnIso: string;
  active: PickerKind | null;
  onDate: () => void;
  onTime: () => void;
  timeEdit?: {
    draft: string;
    onChangeDraft: (text: string) => void;
    onSubmitAndClose: () => void;
    onBlurInput: () => void;
    onToggleClose: () => void;
    autoFocus: boolean;
  };
}) {
  const lifted = active !== null;
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Chip
        kind="date"
        label={formatDateChip(value, nowVnIso)}
        active={active === "date"}
        hidden={lifted && active !== "date"}
        flex={1.45}
        onPress={onDate}
      />
      {active === "time" && timeEdit ? (
        <TimeInputChip
          value={value}
          hidden={false}
          flex={1}
          draft={timeEdit.draft}
          onChangeDraft={timeEdit.onChangeDraft}
          onSubmitAndClose={timeEdit.onSubmitAndClose}
          onBlurInput={timeEdit.onBlurInput}
          onToggleClose={timeEdit.onToggleClose}
          autoFocus={timeEdit.autoFocus}
        />
      ) : (
        <Chip
          kind="time"
          label={formatTimeChip(value)}
          active={active === "time"}
          hidden={lifted && active !== "time"}
          flex={1}
          onPress={onTime}
        />
      )}
    </View>
  );
}

/**
 * Hàng Ngày | Giờ nằm trong nội dung form. Bấm ô thì đo vị trí hàng so với `rootRef`
 * rồi báo `onOpen`; form dựng `DateTimeOverlay` phủ cả màn.
 */
export function DateTimeFields({
  value,
  nowVnIso,
  rootRef,
  onOpen,
}: {
  value: string;
  nowVnIso: string;
  /** Khung gốc của form (nơi đặt lớp phủ). */
  rootRef: RefObject<ViewRef | null>;
  onOpen: (kind: PickerKind, anchor: FieldAnchor) => void;
}) {
  const rowRef = useRef<ViewRef>(null);
  const open = useCallback(
    async (kind: PickerKind) => {
      const [row, root] = await Promise.all([
        measureWindow(rowRef),
        measureWindow(rootRef),
      ]);
      if (!row || !root) return;
      onOpen(kind, {
        top: row.y - root.y,
        left: row.x - root.x,
        width: row.width,
        height: row.height,
      });
    },
    [rootRef, onOpen],
  );
  return (
    <View ref={rowRef} collapsable={false}>
      <ChipRow
        value={value}
        nowVnIso={nowVnIso}
        active={null}
        onDate={() => void open("date")}
        onTime={() => void open("time")}
      />
    </View>
  );
}

/**
 * Lớp phủ khi mở Ngày / Giờ: làm mờ toàn màn (kể cả bàn phím), ô đang mở nằm trên lớp mờ
 * với viền acc, cửa sổ nổi mở lên trên ô. Bấm lớp mờ thì đóng.
 */
export function DateTimeOverlay({
  kind,
  anchor,
  rootHeight,
  value,
  nowVnIso,
  onChange,
  onSwitch,
  onClose,
}: {
  kind: PickerKind;
  anchor: FieldAnchor;
  rootHeight: number;
  value: string;
  nowVnIso: string;
  onChange: (next: string) => void;
  onSwitch: (kind: PickerKind) => void;
  onClose: () => void;
}) {
  const bottom = rootHeight - anchor.top + 8;
  const [timeDraft, setTimeDraft] = useState(() => formatTimeChip(value));
  const dirtyRef = useRef(false);
  const wheelInteractingRef = useRef(false);
  const closedRef = useRef(false);
  const { width } = useWindowDimensions();

  const closeOnce = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    wheelInteractingRef.current = false;
    onClose();
  }, [onClose]);

  useEffect(
    () => () => {
      wheelInteractingRef.current = false;
    },
    [],
  );

  // Đồng bộ ô gõ khi `value` đổi từ bánh xe.
  useEffect(() => {
    dirtyRef.current = false;
    setTimeDraft(formatTimeChip(value));
  }, [value]);

  const commitDraft = useCallback(() => {
    const res = commitTimeInput(value, timeDraft);
    dirtyRef.current = false;
    setTimeDraft(res.text);
    if (res.valid && res.vnIso !== value) {
      onChange(res.vnIso);
    }
  }, [value, timeDraft, onChange]);

  const closeWithCommit = useCallback(() => {
    if (kind === "time") commitDraft();
    closeOnce();
  }, [kind, commitDraft, closeOnce]);

  const handleBlurInput = useCallback(() => {
    if (closedRef.current) return;
    const wasDirty = dirtyRef.current;
    commitDraft();
    if (wheelInteractingRef.current) {
      wheelInteractingRef.current = false;
      return;
    }
    if (wasDirty) {
      closeOnce();
    }
  }, [commitDraft, closeOnce]);

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 20 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng"
        onPress={closeWithCommit}
        style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
      />
      <View
        style={{
          position: "absolute",
          top: anchor.top,
          left: anchor.left,
          width: anchor.width,
        }}
      >
        <ChipRow
          value={value}
          nowVnIso={nowVnIso}
          active={kind}
          onDate={() => {
            if (kind === "time") commitDraft();
            onSwitch("date");
          }}
          onTime={() => onSwitch("time")}
          timeEdit={{
            draft: timeDraft,
            onChangeDraft: (t) => {
              dirtyRef.current = true;
              setTimeDraft(t);
            },
            onSubmitAndClose: closeWithCommit,
            onBlurInput: handleBlurInput,
            onToggleClose: closeWithCommit,
            autoFocus: shouldAutoFocusTimeInput(
              Platform.OS,
              width,
              breakpoints.desktop,
            ),
          }}
        />
      </View>
      {kind === "date" ? (
        <CalendarPopover
          anchor={anchor}
          bottom={bottom}
          rootHeight={rootHeight}
          value={value}
          nowVnIso={nowVnIso}
          onChange={onChange}
          onClose={closeOnce}
        />
      ) : (
        <TimePopover
          anchor={anchor}
          bottom={bottom}
          rootHeight={rootHeight}
          value={value}
          onChange={onChange}
          onInteractStart={() => {
            wheelInteractingRef.current = true;
          }}
        />
      )}
    </View>
  );
}
