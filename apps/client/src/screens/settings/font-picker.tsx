import {
  FONT_CATALOG,
  type FontEntry,
  fontFamilyName,
  radius,
  spacing,
} from "@jars/ui";
import {
  fontSize,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
} from "@jars/ui/components";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFont } from "../../fonts/font-provider";
import { FONT_PREVIEW_TEXT, fontStyleLabel } from "./settings-logic";

function FontRow({
  entry,
  first,
  active,
  pending,
  onPick,
}: {
  entry: FontEntry;
  first: boolean;
  active: boolean;
  pending: boolean;
  onPick: (id: string) => void;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  const previewReady = font.isLoaded(entry.id, 600);
  const tag = fontStyleLabel(entry);

  useEffect(() => {
    void font.loadPreview(entry.id);
  }, [font.loadPreview, entry.id]);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={entry.name}
      accessibilityState={{
        selected: active,
        checked: active,
        disabled: pending,
      }}
      disabled={pending}
      onPress={() => onPick(entry.id)}
      style={({ pressed, hovered }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[3],
        minHeight: 58,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.bd,
        backgroundColor:
          active || pressed || hovered ? palette.s2 : "transparent",
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "baseline",
            flexWrap: "wrap",
            gap: 6,
          }}
        >
          <UiText
            size={15}
            lineHeight={20}
            weight={600}
            fontFamily={
              previewReady ? fontFamilyName(entry.id, 600) : undefined
            }
          >
            {entry.name}
          </UiText>
          {tag ? (
            <UiText
              size={12}
              lineHeight={16}
              weight={600}
              color="tx3"
              fontFamily={
                previewReady ? fontFamilyName(entry.id, 600) : undefined
              }
            >
              {tag}
            </UiText>
          ) : null}
        </View>
        <UiText
          size={13}
          lineHeight={18}
          color="tx2"
          numberOfLines={1}
          fontFamily={previewReady ? fontFamilyName(entry.id, 600) : undefined}
        >
          {FONT_PREVIEW_TEXT}
        </UiText>
      </View>
      {pending ? (
        <ActivityIndicator size="small" color={palette.acc} />
      ) : active ? (
        <UiIcon name="check_circle" size={22} color="acc" />
      ) : null}
    </Pressable>
  );
}

/** Danh sách 21 font chuẩn theo `ChonFont.dc.html`. */
export function FontPickerList({ onPicked }: { onPicked?: () => void }) {
  const { palette } = useJarsUi();
  const font = useFont();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePick = async (id: string) => {
    if (pendingId !== null) return;
    setPendingId(id);
    setErrorMsg(null);
    try {
      await font.setFontId(id);
      onPicked?.();
    } catch {
      setErrorMsg("Không tải được phông chữ này. Vui lòng thử lại.");
    } finally {
      setPendingId(null);
    }
  };

  return (
    <View style={{ gap: spacing[2] }}>
      {errorMsg ? (
        <UiText size={fontSize.small} weight={600} color="err">
          {errorMsg}
        </UiText>
      ) : null}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Phông chữ"
        style={{
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
          borderRadius: 18,
          overflow: "hidden",
        }}
      >
        {FONT_CATALOG.map((entry, idx) => (
          <FontRow
            key={entry.id}
            entry={entry}
            first={idx === 0}
            active={font.fontId === entry.id}
            pending={pendingId === entry.id}
            onPick={(id) => void handlePick(id)}
          />
        ))}
      </View>
    </View>
  );
}

/** Màn chọn 21 phông chữ dạng Modal toàn màn cho mobile (`ChonFont.dc.html`). */
export function FontPickerModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  useSheetEscapeDismiss(visible, onClose);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: palette.bg,
          paddingTop: insets.top + spacing[3],
          paddingBottom: insets.bottom,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing[3],
            paddingHorizontal: spacing[4],
            height: 52,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={onClose}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: pressed ? palette.s2 : palette.s1,
              alignItems: "center",
              justifyContent: "center",
            })}
          >
            <UiIcon name="arrow_back" size={22} color="tx" />
          </Pressable>
          <UiText size={18} weight={700} accessibilityRole="header">
            Phông chữ
          </UiText>
        </View>
        <ScrollColumn
          contentContainerStyle={{
            paddingHorizontal: spacing[4],
            paddingTop: spacing[2],
            gap: spacing[3],
          }}
        >
          <UiText size={fontSize.small} color="tx3">
            Áp dụng cho toàn app trên thiết bị này. Mặc định: Nunito.
          </UiText>
          <FontPickerList onPicked={onClose} />
        </ScrollColumn>
      </View>
    </Modal>
  );
}

/** Panel chọn đủ 21 phông chữ ở cột phải desktop (`DesktopCaiDat.dc.html`). */
export function FontPickerPanel({ onClose }: { onClose: () => void }) {
  const { palette } = useJarsUi();

  return (
    <View
      style={{
        padding: spacing[5],
        borderRadius: radius.xl,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: spacing[3],
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[3],
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={onClose}
          style={({ pressed, hovered }) => ({
            width: 44,
            height: 44,
            borderRadius: radius.button,
            backgroundColor: pressed || hovered ? palette.s3 : palette.s2,
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <UiIcon name="arrow_back" size={20} color="tx" />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={16} weight={700} accessibilityRole="header">
            {`Phông chữ (${FONT_CATALOG.length})`}
          </UiText>
          <UiText size={fontSize.small} color="tx3">
            Mặc định: Nunito
          </UiText>
        </View>
      </View>
      <FontPickerList />
    </View>
  );
}
