import type { Category, IncomeRuleLine, JarView } from "@jars/core";
import { breakpoints, radius, SCRIM, spacing } from "@jars/ui";
import {
  Button,
  CategoryIcon,
  Input,
  Pressable,
  ScrollColumn,
  SegmentedControl,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
} from "@jars/ui/components";
import { Modal, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  formatRuleLineDesc,
  type IncomeRuleDraft,
  moveRuleLine,
  type RulePreviewResult,
  removeRuleLine,
  setRuleLineKind,
} from "./income-rules-logic";
import { mixHex, percentInputToBps, resolveJarVisual, vnd } from "./jar-shared";

export function RuleLinesCard({
  draft,
  jarMap,
  preview,
  sampleAmount,
  openLineIdx,
  availableJarsToAdd,
  onToggleOpen,
  onChangeDraft,
  onOpenAddJar,
}: {
  draft: IncomeRuleDraft;
  jarMap: ReadonlyMap<string, JarView>;
  preview: RulePreviewResult;
  sampleAmount: number;
  openLineIdx: number | null;
  availableJarsToAdd: readonly JarView[];
  onToggleOpen: (idx: number | null) => void;
  onChangeDraft: (updater: (d: IncomeRuleDraft) => IncomeRuleDraft) => void;
  onOpenAddJar: () => void;
}) {
  const { palette } = useJarsUi();

  return (
    <View
      style={{
        borderRadius: 20,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        overflow: "hidden",
      }}
    >
      {draft.lines.map((line, i) => {
        const jar = jarMap.get(line.jarId);
        const isDeletedJar = !jar;
        const visual = jar
          ? resolveJarVisual(jar, palette.acc)
          : { icon: "help", color: palette.warn };
        const rowPreview = preview.rows[i] ?? { amount: 0, lack: 0 };
        const isOpen = openLineIdx === i;
        const sharePct =
          sampleAmount > 0
            ? Math.round((rowPreview.amount / sampleAmount) * 100)
            : 0;

        return (
          <View
            key={line.jarId}
            style={{
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: palette.bd,
              backgroundColor: isOpen
                ? mixHex(palette.acc, palette.s1, 0.06)
                : "transparent",
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              onPress={() => onToggleOpen(isOpen ? null : i)}
              style={{
                minHeight: 56,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <UiIcon name="drag_indicator" size={20} color="tx3" />
              <CategoryIcon
                icon={visual.icon}
                color={visual.color}
                size="xs"
                style={{ width: 34, height: 34, borderRadius: 11 }}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <UiText
                  size={15}
                  weight={700}
                  color={isDeletedJar ? "warn" : "tx"}
                  numberOfLines={1}
                >
                  {jar?.name ?? "Hũ đã xoá"}
                </UiText>
                <UiText
                  size={12}
                  weight={700}
                  color={line.kind === "remainder" ? "inc" : "tx3"}
                >
                  {formatRuleLineDesc(line)}
                </UiText>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <UiText
                  size={15}
                  weight={700}
                  color={
                    line.kind === "remainder"
                      ? "inc"
                      : rowPreview.lack > 0
                        ? "tx2"
                        : "tx"
                  }
                >
                  {vnd(rowPreview.amount)}
                </UiText>
                <UiText
                  size={11}
                  weight={700}
                  color={rowPreview.lack > 0 ? "warn" : "tx3"}
                >
                  {rowPreview.lack > 0
                    ? `thiếu ${vnd(rowPreview.lack)}`
                    : `${sharePct}%`}
                </UiText>
              </View>
            </Pressable>

            {isOpen ? (
              <View
                style={{
                  paddingHorizontal: 12,
                  paddingBottom: 12,
                  paddingLeft: 42,
                  gap: 8,
                }}
              >
                <SegmentedControl<IncomeRuleLine["kind"]>
                  accessibilityLabel="Kiểu chia"
                  value={line.kind}
                  onChange={(nextKind) =>
                    onChangeDraft((d) => ({
                      ...d,
                      lines: setRuleLineKind(
                        d.lines,
                        i,
                        nextKind,
                        preview.rows.map((r) => r.amount),
                      ),
                    }))
                  }
                  options={[
                    { value: "fixed", label: "Số chẵn" },
                    { value: "percent", label: "%" },
                    { value: "remainder", label: "Phần còn lại" },
                  ]}
                />

                {line.kind === "fixed" ? (
                  <Input
                    label="Số tiền (₫)"
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={vnd(line.value)}
                    onChangeText={(txt) => {
                      const val = Number(txt.replace(/\D/g, "")) || 0;
                      onChangeDraft((d) => ({
                        ...d,
                        lines: d.lines.map((l, idx) =>
                          idx === i ? { ...l, kind: "fixed", value: val } : l,
                        ),
                      }));
                    }}
                  />
                ) : line.kind === "percent" ? (
                  <Input
                    label="Phần trăm (%)"
                    keyboardType="decimal-pad"
                    value={String(line.value / 100).replace(".", ",")}
                    onChangeText={(txt) => {
                      const bps = percentInputToBps(txt);
                      if (bps === null && txt.trim() !== "") return;
                      onChangeDraft((d) => ({
                        ...d,
                        lines: d.lines.map((l, idx) =>
                          idx === i
                            ? { ...l, kind: "percent", value: bps ?? 0 }
                            : l,
                        ),
                      }));
                    }}
                  />
                ) : (
                  <UiText size={10} color="tx3">
                    Nhận mọi đồng còn lại sau các dòng khác. Mỗi công thức có
                    đúng 1 dòng này.
                  </UiText>
                )}

                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  <Button
                    label="Lên"
                    variant="secondary"
                    iconName="arrow_upward"
                    disabled={i === 0}
                    onPress={() => {
                      onChangeDraft((d) => ({
                        ...d,
                        lines: moveRuleLine(d.lines, i, -1),
                      }));
                      onToggleOpen(Math.max(0, i - 1));
                    }}
                  />
                  <Button
                    label="Xuống"
                    variant="secondary"
                    iconName="arrow_downward"
                    disabled={i === draft.lines.length - 1}
                    onPress={() => {
                      onChangeDraft((d) => ({
                        ...d,
                        lines: moveRuleLine(d.lines, i, 1),
                      }));
                      onToggleOpen(Math.min(draft.lines.length - 1, i + 1));
                    }}
                  />
                  <View style={{ flex: 1 }} />
                  <Button
                    label="Bỏ"
                    variant="ghost"
                    iconName="close"
                    disabled={draft.lines.length <= 1}
                    onPress={() => {
                      onChangeDraft((d) => ({
                        ...d,
                        lines: removeRuleLine(d.lines, i),
                      }));
                      onToggleOpen(null);
                    }}
                  />
                </View>
              </View>
            ) : null}
          </View>
        );
      })}

      {availableJarsToAdd.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onOpenAddJar}
          style={{
            minHeight: 48,
            borderTopWidth: draft.lines.length > 0 ? 1 : 0,
            borderTopColor: palette.bd,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 14,
          }}
        >
          <UiIcon name="add" size={20} color="acc" />
          <UiText size={14} weight={700} color="acc">
            Thêm hũ vào công thức
          </UiText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function RuleCategoryPickerModal({
  visible,
  selectedIds,
  incomeCategories,
  onSelectDefault,
  onToggleCategory,
  onClose,
}: {
  visible: boolean;
  selectedIds: readonly string[];
  incomeCategories: readonly Category[];
  onSelectDefault: () => void;
  onToggleCategory: (categoryId: string, currentlyChecked: boolean) => void;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const { width } = useWindowDimensions();
  const desktop = width >= breakpoints.desktop;
  useSheetEscapeDismiss(visible, onClose);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: desktop ? "center" : "flex-end",
          alignItems: desktop ? "center" : "stretch",
          padding: desktop ? spacing[6] : 0,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
        />
        <View
          style={{
            width: "100%",
            maxWidth: desktop ? 480 : undefined,
            maxHeight: desktop ? "80%" : "75%",
            borderRadius: desktop ? radius.dialog : radius["2xl"],
            borderBottomLeftRadius: desktop ? radius.dialog : 0,
            borderBottomRightRadius: desktop ? radius.dialog : 0,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
            padding: 16,
            gap: 8,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <UiText size={17} weight={700}>
              Chọn danh mục thu
            </UiText>
            <Pressable
              accessibilityRole="button"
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
          <ScrollColumn>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selectedIds.length === 0 }}
              onPress={onSelectDefault}
              style={{
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottomWidth: 1,
                borderBottomColor: palette.bd,
              }}
            >
              <UiText size={15} weight={700}>
                Mặc định (danh mục thu chưa có công thức)
              </UiText>
              {selectedIds.length === 0 ? (
                <UiIcon name="check" size={20} color="acc" />
              ) : null}
            </Pressable>
            {incomeCategories.map((c) => {
              const checked = selectedIds.includes(c.id);
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  onPress={() => onToggleCategory(c.id, checked)}
                  style={{
                    minHeight: 48,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    borderBottomWidth: 1,
                    borderBottomColor: palette.bd,
                  }}
                >
                  <CategoryIcon icon={c.icon} color={c.color} size="xs" />
                  <UiText size={15} weight={700} style={{ flex: 1 }}>
                    {c.name}
                  </UiText>
                  <UiIcon
                    name={checked ? "check_box" : "check_box_outline_blank"}
                    size={22}
                    color={checked ? "acc" : "tx3"}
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

export function RuleAddJarModal({
  visible,
  jars,
  onPickJar,
  onClose,
}: {
  visible: boolean;
  jars: readonly JarView[];
  onPickJar: (jarId: string) => void;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const { width } = useWindowDimensions();
  const desktop = width >= breakpoints.desktop;
  useSheetEscapeDismiss(visible, onClose);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: desktop ? "center" : "flex-end",
          alignItems: desktop ? "center" : "stretch",
          padding: desktop ? spacing[6] : 0,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
        />
        <View
          style={{
            width: "100%",
            maxWidth: desktop ? 480 : undefined,
            maxHeight: desktop ? "80%" : "70%",
            borderRadius: desktop ? radius.dialog : radius["2xl"],
            borderBottomLeftRadius: desktop ? radius.dialog : 0,
            borderBottomRightRadius: desktop ? radius.dialog : 0,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
            padding: 16,
            gap: 8,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <UiText size={17} weight={700}>
              Thêm hũ vào công thức
            </UiText>
            <Pressable
              accessibilityRole="button"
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
          <ScrollColumn>
            {jars.map((j) => {
              const v = resolveJarVisual(j, palette.acc);
              return (
                <Pressable
                  key={j.id}
                  accessibilityRole="button"
                  onPress={() => onPickJar(j.id)}
                  style={{
                    minHeight: 50,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: palette.bd,
                  }}
                >
                  <CategoryIcon icon={v.icon} color={v.color} size="xs" />
                  <UiText size={15} weight={700} style={{ flex: 1 }}>
                    {j.name}
                  </UiText>
                  <UiIcon name="add" size={20} color="acc" />
                </Pressable>
              );
            })}
          </ScrollColumn>
        </View>
      </View>
    </Modal>
  );
}
