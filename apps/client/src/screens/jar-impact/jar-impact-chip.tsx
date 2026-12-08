import type { JarView } from "@jars/core";
import { breakpoints, SCRIM } from "@jars/ui";
import {
  CategoryIcon,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
} from "@jars/ui/components";
import { Modal, useWindowDimensions, View } from "react-native";
import { mixHex, resolveJarVisual, tint, vnd } from "../jars/jar-shared";
import { ClosedJarImpactPill } from "./closed-jar-impact-pill";
import type { JarImpactModel } from "./jar-impact-logic";
import { jarImpactBorderColor } from "./jar-impact-style-logic";
import { JarOverrideStatus } from "./jar-override-status";

/** Chip hũ dưới ô số tiền trong form giao dịch (`V2FormHu.dc.html`). */
export function JarImpactChip({
  chip,
  onPress,
}: {
  chip: JarImpactModel;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  const baseBg = chip.showNegNote
    ? mixHex(palette.warn, palette.s1, 0.08)
    : palette.s1;
  const borderColor = jarImpactBorderColor(chip, palette);
  const visual = resolveJarVisual(
    {
      name: chip.jarName,
      kind: "spend",
      icon: chip.jarIcon,
      color: chip.jarColor,
    },
    palette.acc,
  );

  if (chip.isClosed) {
    return <ClosedJarImpactPill chip={chip} onPress={onPress} />;
  }

  return (
    <View style={{ alignItems: "center", gap: 4, maxWidth: "100%" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={chip.ariaLabel}
        accessibilityLiveRegion="polite"
        onPress={onPress}
        style={({ pressed }) => ({
          maxWidth: "100%",
          minHeight: 36,
          paddingVertical: 5,
          paddingLeft: 6,
          paddingRight: 10,
          borderRadius: 18,
          borderWidth: 1,
          borderColor,
          backgroundColor: pressed ? palette.s2 : baseBg,
          flexDirection: "row",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 6,
        })}
      >
        <CategoryIcon
          icon={visual.icon}
          color={visual.color}
          size="xs"
          style={{ width: 24, height: 24, borderRadius: 12 }}
        />
        <UiText size={13} weight={700}>
          {chip.goalChipText ?? `${chip.jarName}:`}
        </UiText>
        <UiText size={13} weight={700} color="tx2">
          {chip.chipNowText}
        </UiText>
        {chip.hasAfter ? (
          <UiText
            size={13}
            weight={700}
            color={chip.isNegativeAfter ? "warn" : "tx"}
          >
            {`→ ${chip.afterText}`}
          </UiText>
        ) : null}
        {chip.isOverride ? (
          <View
            style={{
              paddingHorizontal: 6,
              borderRadius: 999,
              backgroundColor: tint(palette.acc, 0.18),
            }}
          >
            <UiText size={11} weight={700} color="acc">
              gắn riêng
            </UiText>
          </View>
        ) : null}
        <UiIcon name="expand_more" size={18} color="tx3" />
      </Pressable>

      {chip.limitLine ? (
        <UiText
          size={12}
          weight={600}
          color={chip.isOverLimitAfter ? "warn" : "tx3"}
          align="center"
        >
          {chip.limitLine}
        </UiText>
      ) : null}

      {chip.showNegNote ? (
        <UiText size={12} weight={600} color="tx3" align="center">
          Vẫn lưu bình thường — bù sau từ hũ khác cũng được.
        </UiText>
      ) : null}
    </View>
  );
}

/** Sheet chọn hũ khác cho riêng giao dịch chi (`V2FormHu.dc.html`). */
export function JarOverrideSheet({
  visible,
  categoryName,
  jars,
  selectedJarId,
  defaultJarId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  categoryName: string;
  jars: readonly JarView[];
  selectedJarId: string | null;
  defaultJarId: string | null;
  onSelect: (jarId: string | null) => void;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.desktop;
  useSheetEscapeDismiss(visible, onClose);

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: SCRIM,
          justifyContent: wide ? "center" : "flex-end",
          alignItems: wide ? "center" : "stretch",
        }}
      >
        <View
          accessibilityViewIsModal
          accessibilityLabel="Tính khoản này vào hũ"
          style={{
            width: wide ? 440 : "100%",
            maxHeight: "80%",
            borderRadius: wide ? 24 : 26,
            borderBottomLeftRadius: wide ? 24 : 0,
            borderBottomRightRadius: wide ? 24 : 0,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
            paddingTop: 10,
            paddingBottom: 18,
            gap: 6,
          }}
        >
          {!wide ? (
            <View
              style={{
                alignSelf: "center",
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: palette.bd,
              }}
            />
          ) : null}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 16,
              gap: 10,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <UiText size={17} weight={700}>
                Tính khoản này vào hũ
              </UiText>
              <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
                {`Chỉ giao dịch này · danh mục ${categoryName} giữ nguyên`}
              </UiText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: palette.s2,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UiIcon name="close" size={20} color="tx" />
            </Pressable>
          </View>

          <ScrollColumn contentContainerStyle={{ paddingHorizontal: 16 }}>
            {jars.map((j, idx) => {
              const isDefault = j.id === defaultJarId;
              const isSelected = j.id === selectedJarId;
              const visual = resolveJarVisual(j, palette.acc);
              return (
                <Pressable
                  key={j.id}
                  accessibilityRole="radio"
                  accessibilityState={{
                    selected: isSelected,
                    checked: isSelected,
                  }}
                  onPress={() => {
                    onSelect(isDefault ? null : j.id);
                    onClose();
                  }}
                  style={({ pressed }) => ({
                    minHeight: 54,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingVertical: 8,
                    paddingHorizontal: 4,
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: palette.bd,
                    backgroundColor: pressed ? palette.s2 : "transparent",
                  })}
                >
                  <CategoryIcon
                    icon={visual.icon}
                    color={visual.color}
                    size="xs"
                    style={{ width: 34, height: 34, borderRadius: 11 }}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <UiText size={15} weight={700} numberOfLines={1}>
                      {j.name}
                    </UiText>
                    <JarOverrideStatus jar={j} isDefault={isDefault} />
                  </View>
                  <UiText size={14} weight={700} color="tx2">
                    {vnd(j.balance)}
                  </UiText>
                  <UiIcon
                    name={
                      isSelected
                        ? "radio_button_checked"
                        : "radio_button_unchecked"
                    }
                    size={22}
                    color={isSelected ? "acc" : "tx3"}
                  />
                </Pressable>
              );
            })}
          </ScrollColumn>
        </View>
      </View>
    </Modal>
  );
}
