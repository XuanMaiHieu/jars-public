import type { Category, JarView } from "@jars/core";
import { breakpoints, SCRIM } from "@jars/ui";
import {
  CategoryIcon,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
  useToast,
} from "@jars/ui/components";
import { Modal, useWindowDimensions, View } from "react-native";
import { userMessage } from "../../data/errors";
import { useSetCategoryJar } from "../../data/queries";
import { resolveJarVisual, vnd } from "./jar-shared";

export interface JarAssignSheetProps {
  visible: boolean;
  category: Category | null;
  currentJarId: string | null;
  spendJars: readonly JarView[];
  onClose: () => void;
}

/** Sheet chọn hũ cho một danh mục chi (áp dụng từ startDate của hũ). */
export function JarAssignSheet({
  visible,
  category,
  currentJarId,
  spendJars,
  onClose,
}: JarAssignSheetProps) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.desktop;
  useSheetEscapeDismiss(visible, onClose);
  const setCatJar = useSetCategoryJar();

  if (!visible || !category) return null;

  const pick = (jarId: string | null) => {
    setCatJar.mutate(
      { categoryId: category.id, jarId },
      {
        onSuccess: () => {
          const jarName = spendJars.find((j) => j.id === jarId)?.name;
          showToast({
            message: jarName
              ? `Đã gán “${category.name}” vào ${jarName}`
              : `Đã bỏ gán hũ cho “${category.name}”`,
            tone: "success",
          });
          onClose();
        },
        onError: (e) => showToast({ message: userMessage(e), tone: "error" }),
      },
    );
  };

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
          accessibilityLabel={`Gán hũ cho ${category.name}`}
          style={{
            width: wide ? 440 : "100%",
            maxHeight: "82%",
            borderRadius: wide ? 24 : 26,
            borderBottomLeftRadius: wide ? 24 : 0,
            borderBottomRightRadius: wide ? 24 : 0,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
            paddingTop: 10,
            paddingBottom: 18,
            gap: 8,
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
              <UiText size={17} weight={700} numberOfLines={1}>
                {`Gán hũ · ${category.name}`}
              </UiText>
              <UiText size={12} weight={600} color="tx3">
                Áp dụng cho mọi giao dịch của danh mục từ ngày bắt đầu hũ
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
            {spendJars.map((j, idx) => {
              const selected = j.id === currentJarId;
              const v = resolveJarVisual(j, palette.acc);
              return (
                <Pressable
                  key={j.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  disabled={setCatJar.isPending}
                  onPress={() => pick(j.id)}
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
                  <CategoryIcon icon={v.icon} color={v.color} size="sm" />
                  <UiText size={15} weight={700} style={{ flex: 1 }}>
                    {j.name}
                  </UiText>
                  <UiText size={14} weight={700} color="tx2">
                    {vnd(j.balance)}
                  </UiText>
                  <UiIcon
                    name={
                      selected
                        ? "radio_button_checked"
                        : "radio_button_unchecked"
                    }
                    size={22}
                    color={selected ? "acc" : "tx3"}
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
