import type { IncomeRule } from "@jars/core";
import { breakpoints } from "@jars/ui";
import {
  Button,
  Dialog,
  Input,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useMemo, useState } from "react";
import { Platform, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import {
  useCategories,
  useDeleteIncomeRule,
  useIncomeRules,
  useJars,
  useSaveIncomeRule,
} from "../../data/queries";
import {
  type IncomeRuleDraft,
  previewIncomeRuleDraft,
  validateIncomeRuleDraft,
} from "./income-rules-logic";
import {
  RuleAddJarModal,
  RuleCategoryPickerModal,
  RuleLinesCard,
} from "./income-rules-parts";
import { mixHex, tint, vnd } from "./jar-shared";

const SAMPLE_AMOUNTS = [15_000_000, 6_000_000, 25_000_000, 500_000] as const;

export function IncomeRulesScreen({ onClose }: { onClose: () => void }) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  const rulesQuery = useIncomeRules();
  const jarsQuery = useJars();
  const catsQuery = useCategories();
  const saveRule = useSaveIncomeRule();
  const deleteRule = useDeleteIncomeRule();

  const rules = rulesQuery.data ?? [];
  const mainJars = useMemo(
    () => (jarsQuery.data?.jars ?? []).filter((j) => j.kind !== "goal"),
    [jarsQuery.data?.jars],
  );
  const jarMap = useMemo(
    () => new Map(mainJars.map((j) => [j.id, j])),
    [mainJars],
  );
  const openMainJarIds = useMemo(
    () => new Set(mainJars.map((j) => j.id)),
    [mainJars],
  );
  const incomeCategories = useMemo(
    () =>
      (catsQuery.data ?? []).filter(
        (c) => c.deletedAt === null && c.type === "income",
      ),
    [catsQuery.data],
  );

  const [selectedId, setSelectedId] = useState<string | "new">(
    () => rules[0]?.id ?? "new",
  );
  const activeRule: IncomeRule | null =
    selectedId === "new"
      ? null
      : (rules.find((r) => r.id === selectedId) ?? rules[0] ?? null);

  const [draft, setDraft] = useState<IncomeRuleDraft>(() =>
    activeRule
      ? {
          id: activeRule.id,
          name: activeRule.name,
          categoryIds: [...activeRule.categoryIds],
          lines: [...activeRule.lines],
        }
      : {
          name: "Công thức mới",
          categoryIds: [],
          lines: mainJars[0]
            ? [{ jarId: mainJars[0].id, kind: "remainder" }]
            : [],
        },
  );
  const [openLineIdx, setOpenLineIdx] = useState<number | null>(null);
  const [sampleAmount, setSampleAmount] = useState<number>(SAMPLE_AMOUNTS[0]);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [addJarModalOpen, setAddJarModalOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const selectRule = (rule: IncomeRule) => {
    setSelectedId(rule.id);
    setDraft({
      id: rule.id,
      name: rule.name,
      categoryIds: [...rule.categoryIds],
      lines: [...rule.lines],
    });
    setOpenLineIdx(null);
  };

  const startNewRule = () => {
    setSelectedId("new");
    const defaultJar = mainJars.find((j) => j.kind === "saving") ?? mainJars[0];
    setDraft({
      name: "Công thức mới",
      categoryIds: [],
      lines: defaultJar ? [{ jarId: defaultJar.id, kind: "remainder" }] : [],
    });
    setOpenLineIdx(null);
  };

  const preview = useMemo(
    () => previewIncomeRuleDraft(sampleAmount, draft.lines),
    [sampleAmount, draft.lines],
  );
  const validation = useMemo(
    () => validateIncomeRuleDraft(draft, openMainJarIds, rules),
    [draft, openMainJarIds, rules],
  );

  const catsText = useMemo(() => {
    if (draft.categoryIds.length === 0) return "Mặc định (danh mục thu khác)";
    const names = draft.categoryIds
      .map((id) => incomeCategories.find((c) => c.id === id)?.name)
      .filter((n): n is string => Boolean(n));
    return names.length > 0 ? names.join(", ") : "Chưa chọn danh mục";
  }, [draft.categoryIds, incomeCategories]);

  const availableJarsToAdd = mainJars.filter(
    (j) => !draft.lines.some((l) => l.jarId === j.id),
  );

  const save = () => {
    if (!validation.valid) return;
    saveRule.mutate(
      {
        ...(draft.id ? { id: draft.id } : {}),
        name: draft.name.trim(),
        categoryIds: draft.categoryIds,
        lines: draft.lines,
        autoApply: false,
      },
      {
        onSuccess: (saved) => {
          showToast({
            message: `Đã lưu công thức ${saved.name}`,
            tone: "success",
          });
          selectRule(saved);
        },
        onError: (e) => showToast({ message: userMessage(e), tone: "error" }),
      },
    );
  };

  const confirmDelete = () => {
    if (!draft.id) return;
    deleteRule.mutate(draft.id, {
      onSuccess: () => {
        setDeleteOpen(false);
        showToast({
          message: `Đã xoá công thức ${draft.name}`,
          tone: "success",
        });
        const next = rules.find((r) => r.id !== draft.id);
        if (next) selectRule(next);
        else startNewRule();
      },
      onError: (e) => {
        setDeleteOpen(false);
        showToast({ message: userMessage(e), tone: "error" });
      },
    });
  };

  return (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: palette.bg,
        maxWidth: wide ? 640 : undefined,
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
          gap: 10,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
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
          <UiIcon name="arrow_back" size={22} color="tx" />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={19} weight={700} accessibilityRole="header">
            Công thức chia thu nhập
          </UiText>
          <UiText size={12} weight={600} color="tx3">
            Gợi ý chia mỗi khi có khoản thu · bạn vẫn bấm Chia
          </UiText>
        </View>
        {draft.id ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xoá công thức"
            onPress={() => setDeleteOpen(true)}
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: palette.s1,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiIcon name="delete" size={20} color="err" />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingVertical: 6,
          gap: 6,
          alignItems: "center",
        }}
      >
        {rules.map((r) => {
          const on = selectedId === r.id;
          return (
            <Pressable
              key={r.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => selectRule(r)}
              style={{
                height: 40,
                paddingHorizontal: 14,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: on ? palette.tx3 : palette.bd,
                backgroundColor: on ? palette.s3 : palette.s1,
                justifyContent: "center",
              }}
            >
              <UiText size={14} weight={700} color={on ? "tx" : "tx2"}>
                {r.name}
              </UiText>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thêm công thức"
          onPress={startNewRule}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: palette.bd,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="add" size={20} color="tx2" />
        </Pressable>
      </ScrollView>

      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: 16,
          gap: 12,
          paddingBottom: 16,
        }}
      >
        <Input
          label="Tên công thức"
          value={draft.name}
          onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
          maxLength={40}
        />

        <Pressable
          accessibilityRole="button"
          onPress={() => setCatModalOpen(true)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            padding: 12,
            borderRadius: 16,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
          }}
        >
          <UiIcon name="south_west" size={20} color="inc" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <UiText size={12} weight={700} color="tx3">
              Áp dụng cho danh mục thu
            </UiText>
            <UiText size={14} weight={700} numberOfLines={1}>
              {catsText}
            </UiText>
          </View>
          <UiText size={13} weight={700} color="acc">
            Đổi
          </UiText>
        </Pressable>

        <View style={{ gap: 8 }}>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <UiText
              size={12}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.5}
            >
              Xem trước với
            </UiText>
            <UiText size={18} weight={700}>
              {`${vnd(sampleAmount)} ₫`}
            </UiText>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {SAMPLE_AMOUNTS.map((amt) => {
              const on = sampleAmount === amt;
              return (
                <Pressable
                  key={amt}
                  accessibilityRole="button"
                  onPress={() => setSampleAmount(amt)}
                  style={{
                    height: 34,
                    paddingHorizontal: 12,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: on ? palette.acc : palette.bd,
                    backgroundColor: on
                      ? mixHex(palette.acc, palette.s1, 0.14)
                      : palette.s1,
                    justifyContent: "center",
                  }}
                >
                  <UiText size={12} weight={700} color={on ? "tx" : "tx2"}>
                    {vnd(amt)}
                  </UiText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <RuleLinesCard
          draft={draft}
          jarMap={jarMap}
          preview={preview}
          sampleAmount={sampleAmount}
          openLineIdx={openLineIdx}
          availableJarsToAdd={availableJarsToAdd}
          onToggleOpen={setOpenLineIdx}
          onChangeDraft={setDraft}
          onOpenAddJar={() => setAddJarModalOpen(true)}
        />

        <View
          style={{
            flexDirection: "row",
            gap: 8,
            padding: 12,
            borderRadius: 14,
            backgroundColor: validation.valid
              ? palette.s1
              : mixHex(palette.warn, palette.s1, 0.09),
            borderWidth: 1,
            borderColor: validation.valid
              ? palette.bd
              : tint(palette.warn, 0.35),
          }}
        >
          <UiIcon
            name={validation.valid ? "check_circle" : "info"}
            size={18}
            color={validation.valid ? "ok" : "warn"}
          />
          <UiText size={13} color="tx2" style={{ flex: 1 }}>
            {validation.error ??
              `Tổng ${vnd(sampleAmount)} = số tiền về. Thứ tự là ưu tiên: số chẵn → % → phần còn lại.`}
          </UiText>
        </View>
      </ScrollColumn>

      <View
        style={{
          padding: 16,
          paddingBottom: Math.max(16, insets.bottom + 8),
          borderTopWidth: 1,
          borderTopColor: palette.bd,
          backgroundColor: palette.s1,
        }}
      >
        <Button
          label={`Lưu công thức ${draft.name.trim() || ""}`}
          fullWidth
          disabled={!validation.valid}
          loading={saveRule.isPending}
          onPress={save}
        />
      </View>

      <RuleCategoryPickerModal
        visible={catModalOpen}
        selectedIds={draft.categoryIds}
        incomeCategories={incomeCategories}
        onSelectDefault={() => {
          setDraft((d) => ({ ...d, categoryIds: [] }));
          setCatModalOpen(false);
        }}
        onToggleCategory={(categoryId, currentlyChecked) => {
          setDraft((d) => ({
            ...d,
            categoryIds: currentlyChecked
              ? d.categoryIds.filter((id) => id !== categoryId)
              : [...d.categoryIds, categoryId],
          }));
        }}
        onClose={() => setCatModalOpen(false)}
      />

      <RuleAddJarModal
        visible={addJarModalOpen}
        jars={availableJarsToAdd}
        onPickJar={(jarId) => {
          setDraft((d) => ({
            ...d,
            lines: [{ jarId, kind: "fixed", value: 500_000 }, ...d.lines],
          }));
          setAddJarModalOpen(false);
          setOpenLineIdx(0);
        }}
        onClose={() => setAddJarModalOpen(false)}
      />

      <Dialog
        visible={deleteOpen}
        variant="danger"
        title={`Xoá công thức “${draft.name}”?`}
        description="Các khoản thu cũ đã chia không bị ảnh hưởng."
        confirmLabel="Xoá"
        cancelLabel="Huỷ"
        loading={deleteRule.isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
      />
    </View>
  );
}
