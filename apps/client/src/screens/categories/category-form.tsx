import { MaterialIcons } from "@expo/vector-icons";
import type { Category, CategoryType } from "@jars/core";
import { radius, spacing, typeScale } from "@jars/ui";
import {
  Button,
  CategoryIcon,
  Dialog,
  Input,
  Pressable,
  ScrollColumn,
  SegmentedControl,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { useMemo, useState } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import {
  useCreateCategory,
  useDeleteCategory,
  useSetCategoryJar,
  useUpdateCategory,
} from "../../data/queries";
import { useJarAssignments } from "../jars/use-jar-assignments";
import {
  buildPatch,
  type CategoryFormValues,
  COLOR_OPTIONS,
  deleteNote,
  emptyForm,
  type FormError,
  formFromCategory,
  ICON_OPTIONS,
  isDirty,
  lockNote,
  mapSaveError,
  validateName,
  validIcons,
  withCurrent,
} from "./category-logic";

export interface CategoryFormProps {
  /** `page`: màn riêng trên mobile (có nút Lưu ở header). `panel`: khung bên phải ở desktop. */
  variant: "page" | "panel";
  /** `null` = thêm mới. */
  category: Category | null;
  defaultType: CategoryType;
  /** Số giao dịch (còn sống, mọi thời gian) của danh mục; > 0 nghĩa là bị khoá loại (FR-13). */
  usageCount: number;
  onSaved: (category: Category, created: boolean) => void;
  onDeleted: (category: Category) => void;
  /** Quay lại (page) / đóng khung (panel). */
  onClose: () => void;
  /** Đệm quanh header (đứng yên, ngoài vùng cuộn): inset trên, lề ngang. */
  headerStyle?: StyleProp<ViewStyle>;
  /** Đệm nội dung vùng cuộn (lề ngang). Đệm đáy do `ScrollColumn` tính. */
  bodyStyle?: StyleProp<ViewStyle>;
}

const GLYPHS = MaterialIcons.glyphMap as Record<string, number>;
/** Chỉ đưa vào lưới những icon thật sự có glyph (tránh ô trống). */
const PICKER_ICONS = validIcons(ICON_OPTIONS, GLYPHS);

function SectionLabel({ title }: { title: string }) {
  return (
    <UiText
      size={typeScale.label.size}
      lineHeight={typeScale.label.lineHeight}
      weight={700}
      color="tx2"
      style={{ paddingHorizontal: 2, paddingBottom: spacing[2] }}
    >
      {title}
    </UiText>
  );
}

function Grid({
  columns,
  children,
}: {
  columns: number;
  children: (cellStyle: { width: `${number}%` }) => React.ReactNode;
}) {
  // Khoảng cách ô bằng padding 4px (không cần calc) nên cùng chạy trên web và native.
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        marginHorizontal: -spacing[1],
      }}
    >
      {children({ width: `${100 / columns}%` })}
    </View>
  );
}

export function CategoryForm({
  variant,
  category,
  defaultType,
  usageCount,
  onSaved,
  onDeleted,
  onClose,
  headerStyle,
  bodyStyle,
}: CategoryFormProps) {
  const { palette } = useJarsUi();
  const panel = variant === "panel";
  const isNew = category === null;
  const initial = useMemo<CategoryFormValues>(
    () => (category ? formFromCategory(category) : emptyForm(defaultType)),
    [category, defaultType],
  );
  const [values, setValues] = useState<CategoryFormValues>(initial);
  const [error, setError] = useState<FormError | null>(null);
  const [typeLocked, setTypeLocked] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const remove = useDeleteCategory();
  const setCatJar = useSetCategoryJar();
  const jarAssign = useJarAssignments();
  const saving = create.isPending || update.isPending || setCatJar.isPending;

  const currentAssignedJarId = category
    ? (jarAssign.categoryJarMap.get(category.id) ?? null)
    : (jarAssign.spendJars.find((j) =>
        j.name.toLowerCase().includes("thiết yếu"),
      )?.id ??
      jarAssign.spendJars[0]?.id ??
      null);
  const [selectedJarId, setSelectedJarId] = useState<string | null>(
    () => currentAssignedJarId,
  );
  const jarChanged =
    values.type === "expense" &&
    selectedJarId !== null &&
    selectedJarId !== currentAssignedJarId;

  const locked = !isNew && (usageCount > 0 || typeLocked);
  const icons = useMemo(
    () => withCurrent(PICKER_ICONS, initial.icon),
    [initial.icon],
  );
  const colorList = useMemo(
    () => withCurrent(COLOR_OPTIONS, initial.color),
    [initial.color],
  );
  const dirty = isNew || isDirty(initial, values) || jarChanged;
  const nameError = error?.field === "name" ? error.message : undefined;

  const set = (patch: Partial<CategoryFormValues>) => {
    setValues((v) => ({ ...v, ...patch }));
    setError(null);
  };

  const save = () => {
    const invalid = validateName(values.name);
    if (invalid) {
      setError({ field: "name", message: invalid });
      return;
    }
    setError(null);
    const fail = (e: unknown) => {
      const mapped = mapSaveError(e);
      if (mapped.field === "type") {
        setTypeLocked(true);
        setValues((v) => ({ ...v, type: initial.type }));
      }
      setError(mapped);
    };
    if (isNew) {
      create.mutate(
        {
          name: values.name,
          type: values.type,
          icon: values.icon,
          color: values.color,
        },
        {
          onSuccess: (c) => {
            if (c.type === "expense" && selectedJarId) {
              setCatJar.mutate(
                { categoryId: c.id, jarId: selectedJarId },
                { onSuccess: () => onSaved(c, true), onError: fail },
              );
            } else {
              onSaved(c, true);
            }
          },
          onError: fail,
        },
      );
    } else if (category) {
      const patch = buildPatch(initial, values);
      const applyJarThenFinish = (c: Category) => {
        if (jarChanged) {
          setCatJar.mutate(
            { categoryId: c.id, jarId: selectedJarId },
            { onSuccess: () => onSaved(c, false), onError: fail },
          );
        } else {
          onSaved(c, false);
        }
      };
      if (Object.keys(patch).length === 0) {
        applyJarThenFinish(category);
        return;
      }
      update.mutate(
        { id: category.id, patch },
        { onSuccess: applyJarThenFinish, onError: fail },
      );
    }
  };

  const doDelete = () => {
    if (!category) return;
    remove.mutate(category.id, {
      onSuccess: () => {
        setConfirmDelete(false);
        onDeleted(category);
      },
      onError: (e) => {
        setConfirmDelete(false);
        setError(mapSaveError(e));
      },
    });
  };

  const title = isNew ? "Thêm danh mục" : "Sửa danh mục";
  const saveLabel = isNew ? "Thêm" : panel ? "Lưu thay đổi" : "Lưu";
  const cell = panel ? 40 : 48;

  const header = panel ? (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <UiText
        accessibilityRole="header"
        size={typeScale.title.size}
        lineHeight={typeScale.title.lineHeight}
        weight={700}
      >
        {title}
      </UiText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng"
        onPress={onClose}
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.md,
          backgroundColor: palette.s2,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiIcon name="close" color="tx" />
      </Pressable>
    </View>
  ) : (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 52,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quay lại"
        onPress={onClose}
        style={{
          width: 44,
          height: 44,
          borderRadius: radius.button,
          backgroundColor: palette.s1,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiIcon name="arrow_back" color="tx" />
      </Pressable>
      <UiText
        accessibilityRole="header"
        size={typeScale.title.size}
        lineHeight={typeScale.title.lineHeight}
        weight={700}
      >
        {title}
      </UiText>
      <Button
        label={saveLabel}
        onPress={save}
        loading={saving}
        disabled={!dirty}
        style={{ minHeight: 44, paddingHorizontal: spacing[4] }}
      />
    </View>
  );

  const deleteButton = isNew ? null : panel ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Xoá danh mục"
      onPress={() => setConfirmDelete(true)}
      style={{
        width: 48,
        height: 48,
        borderRadius: radius.button,
        borderWidth: 1,
        borderColor: palette.err,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <UiIcon name="delete" color="err" />
    </Pressable>
  ) : (
    <Button
      label="Xoá danh mục"
      variant="danger"
      iconName="delete"
      fullWidth
      onPress={() => setConfirmDelete(true)}
    />
  );

  // Panel co theo nội dung, chỉ cuộn khi cao hơn khung; page chiếm hết màn.
  const fit: ViewStyle = panel
    ? { flexGrow: 0, flexShrink: 1, minHeight: 0 }
    : { flex: 1, minHeight: 0 };

  return (
    <View style={fit}>
      <View style={[{ paddingBottom: spacing[4] }, headerStyle]}>{header}</View>

      <ScrollColumn
        style={fit}
        contentContainerStyle={[{ gap: spacing[4] }, bodyStyle]}
        automaticallyAdjustKeyboardInsets
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: spacing[3],
            padding: panel ? 0 : spacing[4],
            borderRadius: radius.xl,
            backgroundColor: panel ? "transparent" : palette.s1,
            borderWidth: panel ? 0 : 1,
            borderColor: palette.bd,
          }}
        >
          <View style={{ paddingTop: 22 }}>
            <CategoryIcon
              icon={values.icon}
              color={values.color}
              size="lg"
              accessibilityLabel="Xem trước biểu tượng"
            />
          </View>
          <Input
            label="Tên"
            value={values.name}
            onChangeText={(name) => set({ name })}
            placeholder="Ví dụ: Cafe"
            maxLength={60}
            autoCapitalize="sentences"
            returnKeyType="done"
            onSubmitEditing={save}
            error={nameError}
            containerStyle={{ flex: 1 }}
          />
        </View>

        <View>
          <SectionLabel title="Loại" />
          <SegmentedControl<CategoryType>
            accessibilityLabel="Loại danh mục"
            value={values.type}
            onChange={(type) => set({ type })}
            disabled={locked}
            options={[
              { value: "expense", label: "Chi", tone: "expense" },
              { value: "income", label: "Thu", tone: "income" },
            ]}
          />
          {locked ? (
            <View
              style={{
                flexDirection: "row",
                gap: spacing[2],
                marginTop: spacing[2],
                paddingHorizontal: 2,
              }}
            >
              <UiIcon name="lock" size={18} color="tx3" />
              <UiText
                size={typeScale.label.size}
                lineHeight={typeScale.label.lineHeight}
                color="tx3"
                style={{ flex: 1 }}
              >
                {lockNote(usageCount > 0 ? usageCount : null)}
              </UiText>
            </View>
          ) : null}
          {error?.field === "type" ? (
            <UiText
              accessibilityRole="alert"
              size={typeScale.label.size}
              lineHeight={typeScale.label.lineHeight}
              weight={600}
              color="err"
              style={{ marginTop: spacing[1], paddingHorizontal: 2 }}
            >
              {error.message}
            </UiText>
          ) : null}
        </View>

        {values.type === "expense" && jarAssign.spendJars.length > 0 ? (
          <View>
            <SectionLabel title="Thuộc hũ" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {jarAssign.spendJars.map((j) => {
                const on = selectedJarId === j.id;
                return (
                  <Pressable
                    key={j.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on, checked: on }}
                    onPress={() => setSelectedJarId(j.id)}
                    style={{
                      height: 38,
                      paddingHorizontal: 12,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: on ? palette.acc : palette.bd,
                      backgroundColor: on ? palette.s3 : palette.s1,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <UiIcon
                      name={j.icon ?? "savings"}
                      size={16}
                      color={on ? "acc" : "tx2"}
                    />
                    <UiText size={13} weight={700} color={on ? "tx" : "tx2"}>
                      {j.name}
                    </UiText>
                  </Pressable>
                );
              })}
            </View>
            {jarChanged && usageCount > 0 ? (
              <UiText
                size={12}
                color="tx3"
                style={{ marginTop: spacing[2], paddingHorizontal: 2 }}
              >
                Các giao dịch cũ của danh mục từ ngày bắt đầu hũ cũng sẽ chuyển
                sang hũ mới.
              </UiText>
            ) : null}
          </View>
        ) : null}

        <View>
          <SectionLabel title="Biểu tượng" />
          <Grid columns={6}>
            {(w) =>
              icons.map((name) => {
                const selected = values.icon === name;
                return (
                  <View key={name} style={{ ...w, padding: spacing[1] }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={name.replaceAll("_", " ")}
                      accessibilityState={{ selected }}
                      onPress={() => set({ icon: name })}
                      style={{
                        height: cell,
                        borderRadius: radius.button,
                        backgroundColor: panel ? palette.s2 : palette.s1,
                        borderWidth: selected ? 2 : 1,
                        borderColor: selected ? palette.acc : palette.bd,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <UiIcon name={name} size={panel ? 20 : 22} color="tx" />
                    </Pressable>
                  </View>
                );
              })
            }
          </Grid>
        </View>

        <View>
          <SectionLabel title="Màu" />
          <Grid columns={8}>
            {(w) =>
              colorList.map((hex) => {
                const selected = values.color === hex;
                return (
                  <View key={hex} style={{ ...w, padding: spacing[1] }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Màu ${hex}`}
                      accessibilityState={{ selected }}
                      onPress={() => set({ color: hex })}
                      style={{
                        height: panel ? 28 : 34,
                        borderRadius: radius.full,
                        backgroundColor: hex,
                        borderWidth: selected ? 3 : 0,
                        borderColor: palette.tx,
                      }}
                    />
                  </View>
                );
              })
            }
          </Grid>
        </View>

        {error?.field === "form" ? (
          <UiText
            accessibilityRole="alert"
            size={typeScale.body.size}
            lineHeight={typeScale.body.lineHeight}
            weight={600}
            color="err"
          >
            {error.message}
          </UiText>
        ) : null}

        {panel ? (
          <View style={{ flexDirection: "row", gap: spacing[2] }}>
            {deleteButton}
            <Button
              label={saveLabel}
              onPress={save}
              loading={saving}
              disabled={!dirty}
              style={{ flex: 1 }}
            />
          </View>
        ) : (
          <View style={{ gap: spacing[2], marginTop: spacing[2] }}>
            {deleteButton}
            {category ? (
              <UiText
                size={typeScale.small.size}
                lineHeight={typeScale.small.lineHeight}
                color="tx3"
                align="center"
              >
                {deleteNote(category.name)}
              </UiText>
            ) : null}
          </View>
        )}
        {panel && category ? (
          <UiText
            size={typeScale.small.size}
            lineHeight={typeScale.small.lineHeight}
            color="tx3"
            align="center"
          >
            {deleteNote(category.name)}
          </UiText>
        ) : null}
      </ScrollColumn>

      {category ? (
        <Dialog
          visible={confirmDelete}
          variant="danger"
          title={`Xoá danh mục “${category.name}”?`}
          description={`${deleteNote(category.name)} Bạn có thể tạo lại danh mục sau.`}
          confirmLabel="Xoá"
          cancelLabel="Huỷ"
          loading={remove.isPending}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={doDelete}
        />
      ) : null}
    </View>
  );
}
