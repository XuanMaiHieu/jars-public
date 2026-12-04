import {
  JAR_NAME_MAX_LENGTH,
  normalizeCategoryName,
  nowIso,
  toVnIso,
} from "@jars/core";
import { breakpoints, JAR_COLOR_OPTIONS, spacing } from "@jars/ui";
import {
  Button,
  CategoryIcon,
  Dialog,
  dim,
  Input,
  Pressable,
  ScrollColumn,
  SegmentedControl,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useMemo, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import {
  useCreateJar,
  useDeleteJar,
  useJar,
  useJars,
  useReorderJars,
  useRestoreJar,
  useUpdateJar,
} from "../../data/queries";
import { JAR_ICONS } from "./jar-icons";
import { resolveJarVisual } from "./jar-shared";

export interface JarEditFormScreenProps {
  editId?: string | undefined;
  onClose: () => void;
}

export function JarEditFormScreen({ editId, onClose }: JarEditFormScreenProps) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const [today] = useState(() => toVnIso(nowIso()).slice(0, 10));

  const jarsQuery = useJars();
  const detailQuery = useJar(editId ?? "", undefined, {
    enabled: Boolean(editId),
  });
  const createJar = useCreateJar();
  const updateJar = useUpdateJar();
  const deleteJar = useDeleteJar();
  const restoreJar = useRestoreJar();
  const reorderJars = useReorderJars();

  const isEdit = Boolean(editId);
  const existing = detailQuery.data;
  const topJars = jarsQuery.data?.jars ?? [];
  const otherJars = useMemo(
    () => topJars.filter((j) => j.id !== editId),
    [topJars, editId],
  );
  const otherSpendJars = useMemo(
    () => otherJars.filter((j) => j.kind === "spend"),
    [otherJars],
  );

  const [name, setName] = useState(() => existing?.name ?? "");
  const [kind, setKind] = useState<"spend" | "saving">(() =>
    existing?.kind === "saving" ? "saving" : "spend",
  );
  const [icon, setIcon] = useState<string>(
    () => existing?.icon ?? JAR_ICONS[0],
  );
  const [color, setColor] = useState<string>(
    () => existing?.color ?? JAR_COLOR_OPTIONS[0] ?? palette.acc,
  );
  const [error, setError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [balanceTo, setBalanceTo] = useState<string | null>(
    () => otherJars[0]?.id ?? null,
  );
  const [categoriesTo, setCategoriesTo] = useState<string | null>(
    () => otherSpendJars[0]?.id ?? null,
  );

  const busy =
    createJar.isPending || updateJar.isPending || deleteJar.isPending;

  const submit = () => {
    setError(null);
    const clean = normalizeCategoryName(name);
    if (clean.length === 0) {
      setError("Nhập tên hũ.");
      return;
    }
    if (clean.length > JAR_NAME_MAX_LENGTH) {
      setError(`Tên tối đa ${JAR_NAME_MAX_LENGTH} ký tự.`);
      return;
    }

    if (isEdit && editId) {
      updateJar.mutate(
        { id: editId, patch: { name: clean, icon, color } },
        {
          onSuccess: () => {
            showToast({ message: "Đã lưu hũ", tone: "success" });
            onClose();
          },
          onError: (e) => setError(userMessage(e)),
        },
      );
      return;
    }

    createJar.mutate(
      {
        name: clean,
        icon,
        color,
        kind,
        parentId: null,
        startDate: today,
        target: null,
        deadline: null,
        feedBps: null,
      },
      {
        onSuccess: () => {
          showToast({ message: `Đã tạo hũ ${clean}`, tone: "success" });
          onClose();
        },
        onError: (e) => setError(userMessage(e)),
      },
    );
  };

  const moveOrder = (delta: -1 | 1) => {
    if (!editId) return;
    const ids = topJars.map((j) => j.id);
    const idx = ids.indexOf(editId);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return;
    const next = [...ids];
    const a = next[idx];
    const b = next[nextIdx];
    if (!a || !b) return;
    next[idx] = b;
    next[nextIdx] = a;
    reorderJars.mutate(next, {
      onError: (e) => showToast({ message: userMessage(e), tone: "error" }),
    });
  };

  const hasCats = (existing?.categoryIds.length ?? 0) > 0;

  const confirmDelete = () => {
    if (!editId || !existing) return;
    if (hasCats && !categoriesTo) {
      setError("Chọn hũ tiếp nhận các danh mục chi trước khi xoá.");
      return;
    }
    deleteJar.mutate(
      {
        id: editId,
        input: {
          balanceTo,
          categoriesTo: hasCats ? categoriesTo : null,
        },
      },
      {
        onSuccess: () => {
          setDeleteOpen(false);
          const deletedId = editId;
          showToast({
            message: `Đã xoá hũ “${existing.name}”`,
            actionLabel: "Hoàn tác",
            onAction: () => {
              restoreJar.mutate(deletedId, {
                onError: (e) =>
                  showToast({ message: userMessage(e), tone: "error" }),
              });
            },
          });
          onClose();
        },
        onError: (e) => {
          setDeleteOpen(false);
          setError(userMessage(e));
        },
      },
    );
  };

  const visual = resolveJarVisual(
    { name: name || "Hũ", kind, icon, color },
    palette.acc,
  );

  return (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: palette.bg,
        maxWidth: wide ? 520 : undefined,
        width: "100%",
        alignSelf: "center",
      }}
    >
      <View
        style={{
          paddingTop: wide ? 20 : insets.top + 8,
          paddingHorizontal: 16,
          paddingBottom: 8,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng"
          onPress={onClose}
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: palette.s1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="close" size={22} color="tx" />
        </Pressable>
        <UiText size={18} weight={700} accessibilityRole="header">
          {isEdit ? "Sửa hũ" : "Thêm hũ"}
        </UiText>
        <View style={{ width: 44 }} />
      </View>

      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: 16,
          gap: 16,
          paddingBottom: 16,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            padding: 14,
            borderRadius: 18,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
          }}
        >
          <CategoryIcon icon={visual.icon} color={visual.color} size="lg" />
          <Input
            label="Tên hũ"
            value={name}
            onChangeText={setName}
            placeholder="Ví dụ: Thiết yếu"
            maxLength={40}
            containerStyle={{ flex: 1 }}
          />
        </View>

        {!isEdit ? (
          <View style={{ gap: 6 }}>
            <UiText size={13} weight={700} color="tx2">
              Loại hũ
            </UiText>
            <SegmentedControl<"spend" | "saving">
              accessibilityLabel="Loại hũ"
              value={kind}
              onChange={setKind}
              options={[
                { value: "spend", label: "Chi tiêu" },
                { value: "saving", label: "Tích luỹ (Tăng trưởng)" },
              ]}
            />
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <UiText size={13} weight={700} color="tx2">
            Biểu tượng
          </UiText>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: spacing[2],
              maxWidth: "100%",
            }}
          >
            {JAR_ICONS.map((ic) => {
              const on = icon === ic;
              return (
                <Pressable
                  key={ic}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setIcon(ic)}
                  style={{
                    width: dim.touch,
                    height: dim.touch,
                    borderRadius: 12,
                    backgroundColor: palette.s1,
                    borderWidth: on ? 2 : 1,
                    borderColor: on ? palette.acc : palette.bd,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UiIcon name={ic} size={22} color="tx" />
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <UiText size={13} weight={700} color="tx2">
            Màu
          </UiText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {JAR_COLOR_OPTIONS.slice(0, 16).map((hex) => {
              const on = color === hex;
              return (
                <Pressable
                  key={hex}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setColor(hex)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: hex,
                    borderWidth: on ? 3 : 0,
                    borderColor: palette.tx,
                  }}
                />
              );
            })}
          </View>
        </View>

        {isEdit ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button
              label="Đưa lên"
              variant="secondary"
              iconName="arrow_upward"
              disabled={reorderJars.isPending}
              onPress={() => moveOrder(-1)}
              style={{ flex: 1 }}
            />
            <Button
              label="Đưa xuống"
              variant="secondary"
              iconName="arrow_downward"
              disabled={reorderJars.isPending}
              onPress={() => moveOrder(1)}
              style={{ flex: 1 }}
            />
          </View>
        ) : null}

        {isEdit && existing ? (
          <View
            style={{
              padding: 14,
              borderRadius: 18,
              backgroundColor: palette.s1,
              borderWidth: 1,
              borderColor: palette.bd,
              gap: 10,
            }}
          >
            <UiText size={13} weight={700} color="tx2">
              Nếu xoá hũ này
            </UiText>
            <UiText size={12} color="tx3">
              Chuyển số dư còn lại sang:
            </UiText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: balanceTo === null }}
                onPress={() => setBalanceTo(null)}
                style={{
                  height: 36,
                  paddingHorizontal: 12,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: balanceTo === null ? palette.acc : palette.bd,
                  backgroundColor: balanceTo === null ? palette.s3 : palette.s2,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <UiText size={12} weight={700}>
                  Chưa chia
                </UiText>
              </Pressable>
              {otherJars.map((j) => {
                const on = balanceTo === j.id;
                return (
                  <Pressable
                    key={j.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => setBalanceTo(j.id)}
                    style={{
                      height: 36,
                      paddingHorizontal: 12,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: on ? palette.acc : palette.bd,
                      backgroundColor: on ? palette.s3 : palette.s2,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <UiText size={12} weight={700}>
                      {j.name}
                    </UiText>
                  </Pressable>
                );
              })}
            </View>

            {hasCats ? (
              <>
                <UiText size={12} color="tx3">
                  Chuyển các danh mục chi của hũ này sang:
                </UiText>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {otherSpendJars.map((j) => {
                    const on = categoriesTo === j.id;
                    return (
                      <Pressable
                        key={j.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        onPress={() => setCategoriesTo(j.id)}
                        style={{
                          height: 36,
                          paddingHorizontal: 12,
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: on ? palette.acc : palette.bd,
                          backgroundColor: on ? palette.s3 : palette.s2,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <UiText size={12} weight={700}>
                          {j.name}
                        </UiText>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            <Button
              label="Xoá hũ này"
              variant="danger"
              iconName="delete"
              onPress={() => setDeleteOpen(true)}
            />
          </View>
        ) : null}

        {error ? (
          <UiText size={13} weight={700} color="err" accessibilityRole="alert">
            {error}
          </UiText>
        ) : null}
      </ScrollColumn>

      <View
        style={{
          padding: 16,
          paddingBottom: Math.max(16, insets.bottom + spacing[2]),
          borderTopWidth: 1,
          borderTopColor: palette.bd,
          backgroundColor: palette.s1,
        }}
      >
        <Button
          label={isEdit ? "Lưu thay đổi" : "Tạo hũ"}
          fullWidth
          loading={busy}
          onPress={submit}
        />
      </View>

      {existing ? (
        <Dialog
          visible={deleteOpen}
          variant="danger"
          title={`Xoá hũ “${existing.name}”?`}
          description="Số dư và danh mục sẽ được chuyển sang hũ đã chọn. Bạn có thể hoàn tác ngay sau khi xoá."
          confirmLabel="Xoá"
          cancelLabel="Huỷ"
          loading={deleteJar.isPending}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={confirmDelete}
        />
      ) : null}
    </View>
  );
}
