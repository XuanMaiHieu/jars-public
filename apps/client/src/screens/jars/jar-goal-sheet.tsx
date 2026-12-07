import { breakpoints } from "@jars/ui";
import {
  Button,
  Input,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GoalDeadlinePicker } from "./goal-deadline-picker";
import { JarGoalFixedSection } from "./jar-goal-fixed-section";
import {
  displayVndInput,
  nextVndInputDigits,
  selectedGoalTerm,
} from "./jar-goal-form-logic";
import { GoalParentPickerSection } from "./jar-goal-parts";
import { JarGoalPercentSection } from "./jar-goal-percent-section";
import { JarGoalRepeatForm } from "./jar-goal-repeat-form";
import { addMonthsToDate, formatMonthYear, vnd } from "./jar-shared";
import { useGoalForm } from "./use-goal-form";

const TERM_OPTIONS = [6, 9, 12, 18] as const;
const FEED_MODE_OPTIONS = [
  ["fixed", "Số cố định / tháng"],
  ["percent", "Theo % / lần nạp"],
] as const;

export interface JarGoalFormScreenProps {
  editId?: string | undefined;
  initialParentId?: string | undefined;
  onClose: () => void;
}

/** Khung tạo / sửa hũ mục tiêu, lắp các phần form theo chế độ tách. */
export function JarGoalFormScreen({
  editId,
  initialParentId,
  onClose,
}: JarGoalFormScreenProps) {
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const form = useGoalForm({ editId, initialParentId, onClose });
  return (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: palette.bg,
        maxWidth: wide ? 540 : undefined,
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
          gap: 10,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={19} weight={700} accessibilityRole="header">
            {form.isEdit ? "Sửa mục tiêu" : "Mục tiêu mới"}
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
            backgroundColor: palette.s1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="close" size={22} color="tx" />
        </Pressable>
      </View>

      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: 16,
          gap: 16,
          paddingBottom: 16,
        }}
      >
        {!form.isEdit ? (
          <GoalParentPickerSection
            eligibleParents={form.eligibleParents}
            selectedParent={form.selectedParent}
            onSelectParent={form.selectParent}
          />
        ) : null}
        <Input
          label="Tên mục tiêu"
          placeholder="Ví dụ: Đồng hồ mới"
          value={form.name}
          onChangeText={form.setName}
          maxLength={40}
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Input
            label="Số tiền cần (₫)"
            keyboardType="number-pad"
            inputMode="numeric"
            value={displayVndInput(form.targetDigits)}
            onChangeText={(text) =>
              form.setTargetDigits(
                nextVndInputDigits(displayVndInput(form.targetDigits), text),
              )
            }
            containerStyle={{ flex: 1 }}
          />
          {!form.isEdit ? (
            <Input
              label="Chuyển trước (₫)"
              keyboardType="number-pad"
              inputMode="numeric"
              value={displayVndInput(form.initDigits)}
              onChangeText={(text) =>
                form.setInitDigits(
                  nextVndInputDigits(displayVndInput(form.initDigits), text) ||
                    "0",
                )
              }
              containerStyle={{ flex: 1 }}
            />
          ) : null}
        </View>
        <View style={{ gap: 8 }}>
          <UiText size={13} weight={700} color="tx2">
            Hạn
          </UiText>
          <View
            style={{
              flexDirection: "row",
              padding: 4,
              borderRadius: 14,
              backgroundColor: palette.s2,
              borderWidth: 1,
              borderColor: palette.bd,
            }}
          >
            {TERM_OPTIONS.map((termMonths) => {
              const selected =
                selectedGoalTerm(form.today, form.deadline, TERM_OPTIONS) ===
                termMonths;
              const end = addMonthsToDate(form.today, termMonths);
              return (
                <Pressable
                  key={termMonths}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  onPress={() => form.pickTerm(termMonths)}
                  style={{
                    flex: 1,
                    height: 48,
                    borderRadius: 10,
                    backgroundColor: selected ? palette.s3 : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UiText
                    size={14}
                    weight={700}
                    color={selected ? "tx" : "tx3"}
                  >
                    {`${termMonths} tháng`}
                  </UiText>
                  <UiText size={11} weight={700} color="tx3">
                    {formatMonthYear(end)}
                  </UiText>
                </Pressable>
              );
            })}
          </View>
          <GoalDeadlinePicker
            valueDmy={form.deadlineDmy}
            today={form.today}
            onChangeDmy={form.setDeadlineDmy}
          />
        </View>
        <JarGoalRepeatForm form={form} />
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            backgroundColor: palette.s2,
            borderRadius: 12,
            padding: 4,
          }}
        >
          {FEED_MODE_OPTIONS.map(([mode, label]) => (
            <Pressable
              key={mode}
              onPress={() => form.setFeedMode(mode)}
              style={{
                flex: 1,
                padding: 10,
                borderRadius: 9,
                backgroundColor:
                  form.feedMode === mode ? palette.s3 : "transparent",
              }}
            >
              <UiText size={13} weight={700} style={{ textAlign: "center" }}>
                {label}
              </UiText>
            </Pressable>
          ))}
        </View>
        {form.feedMode === "fixed" ? (
          <JarGoalFixedSection
            parentName={form.selectedParent?.name ?? "Hũ mẹ"}
            avgParentFeed={form.avgParentFeed}
            monthlyDigits={form.monthlyDigits}
            monthlyFeed={form.monthlyFeed}
            evaluation={form.fixedEvaluation}
            onChangeMonthlyDigits={form.setMonthlyDigits}
          />
        ) : (
          <JarGoalPercentSection
            parentName={form.selectedParent?.name ?? "Hũ mẹ"}
            avgParentFeed={form.avgParentFeed}
            customPctText={form.customPctText}
            evaluation={form.evaluation}
            isEdit={form.isEdit}
            months={form.months}
            onChangeCustomPctText={form.setCustomPctText}
            onPickTerm={form.pickTerm}
            onApplyFixInit={(amount, months) => {
              form.setInitDigits(String(amount));
              form.pickTerm(months);
            }}
          />
        )}
        {form.error ? (
          <UiText size={13} weight={700} color="err" accessibilityRole="alert">
            {form.error}
          </UiText>
        ) : null}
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
          label={
            form.isEdit
              ? "Lưu mục tiêu"
              : form.feedMode === "fixed"
                ? `Lưu · ${vnd(form.monthlyFeed)}/tháng`
                : form.evaluation.kind !== "active"
                  ? "Tạo mục tiêu"
                  : `Tạo mục tiêu · tách ${form.evaluation.pctText}`
          }
          iconName="flag"
          fullWidth
          loading={form.busy}
          onPress={() => void form.submit()}
        />
      </View>
    </View>
  );
}
