import type { Category } from "@jars/core";
import {
  breakpoints,
  JAR_DEFAULT_TEMPLATES,
  type JarTemplateKey,
  radius,
  SCRIM,
  spacing,
} from "@jars/ui";
import {
  CategoryIcon,
  dim,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
} from "@jars/ui/components";
import { useState } from "react";
import { Modal, useWindowDimensions, View } from "react-native";
import { compactVnd } from "./jar-setup-logic";

type SpendJarKey = Exclude<JarTemplateKey, "tang_truong">;

interface JarSetupCatsProps {
  jarKey: SpendJarKey;
  categories: readonly Category[];
  averages: ReadonlyMap<string, number>;
  jarAverage: number;
  loading: boolean;
  assignments: ReadonlyMap<string, SpendJarKey>;
  onMove: (categoryId: string, jarKey: SpendJarKey) => void;
}

export function JarSetupCats({
  jarKey,
  categories,
  averages,
  jarAverage,
  loading,
  assignments,
  onMove,
}: JarSetupCatsProps) {
  const { palette } = useJarsUi();
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [moving, setMoving] = useState<Category | null>(null);

  const jar = JAR_DEFAULT_TEMPLATES.find((item) => item.key === jarKey);
  const rows = categories
    .filter((category) => assignments.get(category.id) === jarKey)
    .slice()
    .sort(
      (a, b) =>
        (averages.get(b.id) ?? 0) - (averages.get(a.id) ?? 0) ||
        a.name.localeCompare(b.name, "vi"),
    );
  const visibleRows = showAll ? rows : rows.slice(0, 5);
  if (!jar) return null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={({ pressed }) => ({
          minHeight: dim.touch,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[2],
          paddingHorizontal: spacing[3],
          paddingLeft: spacing[14] + spacing[0],
          backgroundColor: pressed ? palette.s2 : "transparent",
        })}
      >
        <UiText size={12} weight={700} color="tx2" style={{ flex: 1 }}>
          {`${rows.length} danh mục · chi TB ${loading ? "—" : compactVnd(jarAverage)}/tháng`}
        </UiText>
        <UiIcon
          name={expanded ? "expand_less" : "expand_more"}
          size={20}
          color="tx3"
        />
      </Pressable>
      {expanded ? (
        <View
          accessibilityRole="list"
          accessibilityLabel={`Danh mục của ${jar.name}`}
          style={{
            marginHorizontal: spacing[3],
            marginLeft: spacing[14] + spacing[0],
            marginBottom: spacing[3],
            borderRadius: radius.lg,
            backgroundColor: palette.s2,
            overflow: "hidden",
          }}
        >
          {visibleRows.map((category, index) => {
            const average = averages.get(category.id) ?? 0;
            return (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                accessibilityLabel={`${category.name}, chi trung bình ${loading ? "—" : compactVnd(average)} mỗi tháng. Bấm để đổi hũ`}
                onPress={() => setMoving(category)}
                style={({ pressed }) => ({
                  minHeight: dim.touch,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[2],
                  paddingHorizontal: spacing[2],
                  paddingVertical: spacing[1],
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: palette.bd,
                  backgroundColor: pressed ? palette.s1 : "transparent",
                })}
              >
                <CategoryIcon
                  icon={category.icon}
                  color={category.color}
                  size="xs"
                />
                <UiText size={13} weight={700} style={{ flex: 1, minWidth: 0 }}>
                  {category.name}
                </UiText>
                <UiText
                  size={13}
                  weight={700}
                  color={average > 0 ? "tx" : "tx3"}
                >
                  {loading ? "—" : compactVnd(average)}
                </UiText>
                <UiIcon name="swap_horiz" size={16} color="tx3" />
              </Pressable>
            );
          })}
          {rows.length > 5 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowAll((value) => !value)}
              style={{
                minHeight: dim.touch,
                alignItems: "center",
                justifyContent: "center",
                borderTopWidth: 1,
                borderTopColor: palette.bd,
              }}
            >
              <UiText size={13} weight={700} color="acc">
                {showAll ? "Thu gọn" : `Xem thêm ${rows.length - 5} danh mục`}
              </UiText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <JarSetupMoveSheet
        category={moving}
        averages={averages}
        loading={loading}
        currentJarKey={moving ? (assignments.get(moving.id) ?? jarKey) : jarKey}
        onClose={() => setMoving(null)}
        onSelect={(target) => {
          if (moving) onMove(moving.id, target);
          setMoving(null);
        }}
      />
    </>
  );
}

interface JarSetupMoveSheetProps {
  category: Category | null;
  averages: ReadonlyMap<string, number>;
  loading: boolean;
  currentJarKey: SpendJarKey;
  onClose: () => void;
  onSelect: (jarKey: SpendJarKey) => void;
}

function JarSetupMoveSheet({
  category,
  averages,
  loading,
  currentJarKey,
  onClose,
  onSelect,
}: JarSetupMoveSheetProps) {
  const { palette } = useJarsUi();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.desktop;
  useSheetEscapeDismiss(true, onClose);
  if (!category) return null;
  const categoryAverage = averages.get(category.id) ?? 0;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng"
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: SCRIM,
          justifyContent: wide ? "center" : "flex-end",
          alignItems: wide ? "center" : "stretch",
        }}
      >
        <View
          accessibilityViewIsModal
          accessibilityLabel={`Chuyển ${category.name} sang`}
          style={{
            width: wide ? 440 : "100%",
            maxHeight: "82%",
            borderTopLeftRadius: radius["2xl"],
            borderTopRightRadius: radius["2xl"],
            borderBottomLeftRadius: wide ? radius["2xl"] : 0,
            borderBottomRightRadius: wide ? radius["2xl"] : 0,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
            paddingTop: spacing[3],
            paddingBottom: spacing[4],
            gap: spacing[2],
          }}
          onStartShouldSetResponder={() => true}
        >
          {!wide ? (
            <View
              style={{
                alignSelf: "center",
                width: spacing[10],
                height: spacing[1],
                borderRadius: radius.full,
                backgroundColor: palette.bd,
              }}
            />
          ) : null}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[2],
              paddingHorizontal: spacing[4],
            }}
          >
            <CategoryIcon
              icon={category.icon}
              color={category.color}
              size="xs"
            />
            <UiText size={17} weight={700} style={{ flex: 1 }}>
              {`Chuyển “${category.name}” sang`}
            </UiText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              style={{
                width: dim.touch,
                height: dim.touch,
                borderRadius: radius.md,
                backgroundColor: palette.s2,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UiIcon name="close" size={20} color="tx" />
            </Pressable>
          </View>
          <UiText
            size={10}
            color="tx3"
            style={{ paddingHorizontal: spacing[4] }}
          >
            {`Chi TB ${loading ? "—" : compactVnd(categoryAverage)}/tháng sẽ tính vào hũ mới từ hôm nay.`}
          </UiText>
          <ScrollColumn
            contentContainerStyle={{ paddingHorizontal: spacing[4] }}
          >
            {JAR_DEFAULT_TEMPLATES.filter((item) => item.kind === "spend").map(
              (item) => {
                const selected = item.key === currentJarKey;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, checked: selected }}
                    onPress={() => onSelect(item.key as SpendJarKey)}
                    style={({ pressed }) => ({
                      minHeight: dim.touch + spacing[2],
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing[3],
                      paddingHorizontal: spacing[3],
                      borderTopWidth: 1,
                      borderTopColor: palette.bd,
                      backgroundColor:
                        selected || pressed ? palette.s2 : "transparent",
                    })}
                  >
                    <CategoryIcon
                      icon={item.icon}
                      color={item.color}
                      size="sm"
                    />
                    <UiText size={15} weight={700} style={{ flex: 1 }}>
                      {item.name}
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
              },
            )}
          </ScrollColumn>
        </View>
      </Pressable>
    </Modal>
  );
}
