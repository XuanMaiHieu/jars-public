import { addMonths, monthOf, nowIso, toVnIso } from "@jars/core";
import {
  breakpoints,
  JAR_DEFAULT_TEMPLATES,
  type JarTemplateKey,
  spacing,
} from "@jars/ui";
import {
  Button,
  CategoryIcon,
  Input,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useDataService } from "../../data/data-provider";
import { userMessage } from "../../data/errors";
import { useCategories } from "../../data/queries";
import { invalidateJarQueries } from "../../data/query-keys";
import { JarSetupCats } from "./jar-setup-cats";
import {
  averageExpenseByCategory,
  buildDefaultIncomeRulesInput,
  buildDefaultJarInputs,
  buildInitialSeedAmounts,
  buildSeedLines,
  computeSeedSummary,
  describeDefaultIncomeRules,
  matchExpenseCategoriesToDefaultJars,
  openingBalanceForJarSetup,
  type SeedAmountsMap,
  totalAverageByJar,
} from "./jar-setup-logic";
import { mixHex, tint, toDmy, vnd } from "./jar-shared";

export interface JarSetupViewProps {
  balance: number | null;
  onCustomJar?: () => void;
}

const STEP_LABELS = ["Hũ & danh mục", "Chia số dư", "Công thức"] as const;

/** Luồng khởi tạo Hũ 3 bước (`V2HuKhoiTao.dc.html`, bỏ lựa chọn đầu tháng theo Quy ước #3). */
export function JarSetupView({ balance, onCustomJar }: JarSetupViewProps) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const service = useDataService();
  const qc = useQueryClient();
  const catsQuery = useCategories();
  const [today] = useState(() => toVnIso(nowIso()).slice(0, 10));
  const currentMonth = monthOf(nowIso());
  const months = Array.from({ length: 12 }, (_, index) =>
    addMonths(currentMonth, -12 + index),
  );
  const transactionQueries = useQueries({
    queries: months.map((month) => ({
      queryKey: ["jar-setup", "transactions", month],
      queryFn: () => service.listTransactions({ month }),
    })),
  });
  const currentMonthQuery = useQueries({
    queries: [
      {
        queryKey: ["jar-setup", "today-transactions", currentMonth],
        queryFn: () => service.listTransactions({ month: currentMonth }),
      },
      {
        queryKey: ["jar-setup", "today-loans", currentMonth],
        queryFn: () => service.listLoanEntries({ month: currentMonth }),
      },
      {
        queryKey: ["jar-setup", "today-investments", currentMonth],
        queryFn: () => service.listInvestmentEntries({ month: currentMonth }),
      },
    ],
  });

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [amounts, setAmounts] = useState<SeedAmountsMap>(() =>
    buildInitialSeedAmounts(balance),
  );
  const [amountsEdited, setAmountsEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryJarOverrides, setCategoryJarOverrides] = useState<
    Record<string, Exclude<JarTemplateKey, "tang_truong">>
  >({});

  const todayTransactions = currentMonthQuery[0]?.data ?? [];
  const todayLoanEntries = currentMonthQuery[1]?.data ?? [];
  const todayInvestmentEntries = currentMonthQuery[2]?.data ?? [];
  const openingBalance = openingBalanceForJarSetup(
    balance,
    today,
    todayTransactions,
    todayLoanEntries,
    todayInvestmentEntries,
  );
  const summary = computeSeedSummary(openingBalance, amounts);
  const categories = catsQuery.data ?? [];
  const liveExpenseCategoryIds = new Set(
    categories
      .filter(
        (category) =>
          category.deletedAt === null && category.type === "expense",
      )
      .map((category) => category.id),
  );
  const allTransactions = transactionQueries.flatMap(
    (query) => query.data ?? [],
  );
  const averages = averageExpenseByCategory(
    allTransactions,
    liveExpenseCategoryIds,
  );
  const effectiveAssignments = new Map(
    matchExpenseCategoriesToDefaultJars(categories).map((mapping) => [
      mapping.categoryId,
      categoryJarOverrides[mapping.categoryId] ?? mapping.templateKey,
    ]),
  );
  const averagesByJar = totalAverageByJar(
    categories,
    averages,
    effectiveAssignments,
  );
  const statsLoading = transactionQueries.some(
    (query) => query.data === undefined,
  );
  const openingBalanceLoading = currentMonthQuery.some(
    (query) => query.data === undefined,
  );

  useEffect(() => {
    if (!openingBalanceLoading && !amountsEdited) {
      setAmounts(buildInitialSeedAmounts(openingBalance));
    }
  }, [amountsEdited, openingBalance, openingBalanceLoading]);

  async function finishSetup() {
    setError(null);
    setSubmitting(true);
    try {
      const jarInputs = buildDefaultJarInputs(today);
      const jarIdsByKey: Partial<Record<JarTemplateKey, string>> = {};
      for (const item of jarInputs) {
        const created = await service.createJar(item.input);
        jarIdsByKey[item.key] = created.id;
      }

      const catMappings = matchExpenseCategoriesToDefaultJars(categories).map(
        (mapping) => ({
          ...mapping,
          templateKey:
            categoryJarOverrides[mapping.categoryId] ?? mapping.templateKey,
        }),
      );
      for (const m of catMappings) {
        const jarId = jarIdsByKey[m.templateKey];
        if (jarId) {
          await service.setCategoryJar(m.categoryId, jarId);
        }
      }

      const rules = buildDefaultIncomeRulesInput(categories, jarIdsByKey);
      for (const rule of rules) {
        await service.saveIncomeRule(rule);
      }

      const seedLines = buildSeedLines(jarIdsByKey, openingBalance, amounts);
      if (seedLines.length > 0) {
        await service.seedJars(seedLines);
      }

      await invalidateJarQueries(qc);
      showToast({
        message: "Đã khởi tạo 6 hũ và công thức chia",
        tone: "success",
      });
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View
      style={{
        gap: 14,
        maxWidth: wide ? 620 : undefined,
        width: "100%",
        alignSelf: "center",
      }}
    >
      <View style={{ gap: 10 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <UiText size={19} weight={700}>
            Bắt đầu dùng Hũ
          </UiText>
          <UiText size={13} weight={700} color="tx3">
            {`Bước ${step}/3`}
          </UiText>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {STEP_LABELS.map((label, idx) => {
            const num = idx + 1;
            const done = num < step;
            const cur = num === step;
            return (
              <View key={label} style={{ flex: 1, gap: 6 }}>
                <View
                  style={{
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: done || cur ? palette.acc : palette.s3,
                  }}
                />
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                >
                  <UiIcon
                    name={
                      done
                        ? "check_circle"
                        : cur
                          ? "radio_button_checked"
                          : "radio_button_unchecked"
                    }
                    size={15}
                    color={cur ? "tx" : done ? "tx2" : "tx3"}
                  />
                  <UiText
                    size={12}
                    weight={700}
                    color={cur ? "tx" : done ? "tx2" : "tx3"}
                    numberOfLines={1}
                  >
                    {label}
                  </UiText>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {step === 1 ? (
        <View style={{ gap: 12 }}>
          <View
            style={{
              padding: 16,
              borderRadius: 20,
              backgroundColor: palette.s1,
              borderWidth: 1,
              borderColor: palette.bd,
              gap: 10,
            }}
          >
            <UiText size={16} weight={700}>
              Theo dữ liệu của bạn (6 hũ mặc định)
            </UiText>
            <UiText size={11} color="tx2">
              Tự tạo 6 hũ, gán sẵn các danh mục chi hiện có và bắt đầu tính chi
              từ hôm nay ({toDmy(today)}).
            </UiText>
            <View style={{ gap: 8, paddingTop: 4 }}>
              {JAR_DEFAULT_TEMPLATES.map((tpl) => (
                <View
                  key={tpl.key}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <CategoryIcon icon={tpl.icon} color={tpl.color} size="xs" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <UiText size={14} weight={700}>
                      {tpl.name}
                    </UiText>
                    <UiText size={12} color="tx3">
                      {tpl.hint}
                    </UiText>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <Button
            label="Tiếp: Chia số dư hiện có"
            iconName="arrow_forward"
            fullWidth
            onPress={() => setStep(2)}
          />
          {onCustomJar ? (
            <Button
              label="Hoặc tự tạo từng hũ"
              variant="secondary"
              fullWidth
              onPress={onCustomJar}
            />
          ) : null}
        </View>
      ) : null}

      {step === 2 ? (
        <ScrollColumn contentContainerStyle={{ gap: 12 }}>
          <View
            style={{
              padding: 16,
              borderRadius: 22,
              backgroundColor: palette.s1,
              borderWidth: 1,
              borderColor: palette.bd,
              gap: 4,
            }}
          >
            <UiText size={13} weight={700} color="tx2">
              Chia số dư hiện có
            </UiText>
            <View
              style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}
            >
              <UiText size={30} lineHeight={36} weight={700}>
                {openingBalance === null
                  ? "Chưa chốt số dư"
                  : vnd(openingBalance)}
              </UiText>
              {openingBalance !== null ? (
                <UiText size={16} weight={700} color="tx3">
                  ₫
                </UiText>
              ) : null}
            </View>
            {balance !== null &&
            openingBalance !== null &&
            openingBalance !== balance ? (
              <UiText size={10} color="tx3">
                {`Số dư đầu ngày ${toDmy(today)} (đã cộng lại ${vnd(todayTransactions.filter((tx) => tx.deletedAt === null && tx.category.type === "expense" && tx.occurredAt.slice(0, 10) >= today).reduce((sum, tx) => sum + tx.amount, 0))} chi hôm nay — sẽ trừ vào hũ)`}
              </UiText>
            ) : null}
            <UiText size={10} weight={600} color="tx3">
              {`Bắt đầu sạch từ hôm nay ${toDmy(today)} · chi trước hôm nay không trừ vào hũ`}
            </UiText>
          </View>

          <View
            style={{
              borderRadius: 20,
              backgroundColor: palette.s1,
              borderWidth: 1,
              borderColor: palette.bd,
              overflow: "hidden",
            }}
          >
            {JAR_DEFAULT_TEMPLATES.map((tpl, idx) => {
              const isRem = tpl.key === "tang_truong";
              const val = isRem
                ? summary.remainder
                : amounts[tpl.key as Exclude<JarTemplateKey, "tang_truong">];
              return (
                <View
                  key={tpl.key}
                  style={{
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: palette.bd,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing[3],
                      minHeight: 62,
                      paddingHorizontal: spacing[3],
                      paddingVertical: spacing[2],
                    }}
                  >
                    <CategoryIcon icon={tpl.icon} color={tpl.color} size="sm" />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <UiText size={15} weight={700} numberOfLines={1}>
                        {tpl.name}
                      </UiText>
                      <UiText size={12} color="tx3">
                        {tpl.hint}
                      </UiText>
                    </View>
                    {isRem ? (
                      <View style={{ alignItems: "flex-end" }}>
                        <UiText
                          size={17}
                          weight={700}
                          color={summary.overflow ? "warn" : "inc"}
                        >
                          {vnd(val)}
                        </UiText>
                        <UiText size={11} weight={700} color="inc">
                          phần còn lại
                        </UiText>
                      </View>
                    ) : (
                      <View style={{ width: 144 }}>
                        <Input
                          accessibilityLabel={`Số tiền cho ${tpl.name}`}
                          keyboardType="number-pad"
                          inputMode="numeric"
                          textAlign="right"
                          value={val > 0 ? vnd(val) : "0"}
                          onChangeText={(txt) => {
                            const n = Number(txt.replace(/\D/g, "")) || 0;
                            setAmountsEdited(true);
                            setAmounts((prev) => ({ ...prev, [tpl.key]: n }));
                          }}
                        />
                      </View>
                    )}
                  </View>
                  {isRem ? (
                    <UiText
                      size={10}
                      color="tx3"
                      style={{
                        paddingHorizontal: spacing[14],
                        paddingBottom: spacing[3],
                      }}
                    >
                      Không gắn danh mục chi — chỉ tích luỹ.
                    </UiText>
                  ) : (
                    <JarSetupCats
                      jarKey={tpl.key as Exclude<JarTemplateKey, "tang_truong">}
                      categories={categories.filter(
                        (category) =>
                          category.deletedAt === null &&
                          category.type === "expense",
                      )}
                      averages={averages}
                      jarAverage={
                        averagesByJar.get(
                          tpl.key as Exclude<JarTemplateKey, "tang_truong">,
                        ) ?? 0
                      }
                      loading={statsLoading}
                      assignments={effectiveAssignments}
                      onMove={(categoryId, jarKey) =>
                        setCategoryJarOverrides((previous) => ({
                          ...previous,
                          [categoryId]: jarKey,
                        }))
                      }
                    />
                  )}
                </View>
              );
            })}
          </View>

          <UiText
            size={10}
            color="tx3"
            style={{ paddingHorizontal: spacing[1] }}
          >
            {`Chi TB = trung bình 12 tháng gần nhất (${months[0]?.slice(5, 7)}/${months[0]?.slice(0, 4)}–${months[11]?.slice(5, 7)}/${months[11]?.slice(0, 4)}). Bấm một danh mục để chuyển sang hũ khác. Hũ bắt đầu trừ chi từ hôm nay ${toDmy(today)}.`}
          </UiText>

          {summary.overflow ? (
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                padding: 12,
                borderRadius: 14,
                backgroundColor: mixHex(palette.warn, palette.s1, 0.09),
                borderWidth: 1,
                borderColor: tint(palette.warn, 0.35),
              }}
            >
              <UiIcon name="info" size={18} color="warn" />
              <UiText size={13} color="tx2" style={{ flex: 1 }}>
                {`Các hũ đang nhiều hơn số dư ${vnd(summary.overAmount)}. Giảm bớt một hũ để Tăng trưởng không âm.`}
              </UiText>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button
              label="Quay lại"
              variant="secondary"
              onPress={() => setStep(1)}
              style={{ flex: 1 }}
            />
            <Button
              label="Tiếp: Công thức"
              iconName="arrow_forward"
              disabled={!summary.canSubmit || openingBalanceLoading}
              onPress={() => setStep(3)}
              style={{ flex: 2 }}
            />
          </View>
        </ScrollColumn>
      ) : null}

      {step === 3 ? (
        <View style={{ gap: 12 }}>
          <View
            style={{
              padding: 16,
              borderRadius: 20,
              backgroundColor: palette.s1,
              borderWidth: 1,
              borderColor: palette.bd,
              gap: 10,
            }}
          >
            <UiText size={16} weight={700}>
              Công thức chia mặc định
            </UiText>
            <UiText size={11} color="tx2">
              Mỗi lần lưu khoản Thu, app sẽ gợi ý bảng chia sẵn để bạn bấm Chia
              (hoặc sửa tay cho riêng lần đó):
            </UiText>
            {describeDefaultIncomeRules().map((description) => (
              <UiText key={description} size={13} weight={700}>
                • {description}
              </UiText>
            ))}
          </View>

          {error ? (
            <UiText
              size={13}
              weight={700}
              color="err"
              accessibilityRole="alert"
            >
              {error}
            </UiText>
          ) : null}

          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button
              label="Quay lại"
              variant="secondary"
              disabled={submitting}
              onPress={() => setStep(2)}
              style={{ flex: 1 }}
            />
            <Button
              label="Hoàn tất khởi tạo"
              iconName="check"
              loading={submitting}
              disabled={openingBalanceLoading}
              onPress={() => void finishSetup()}
              style={{ flex: 2 }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
