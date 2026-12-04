import { nowIso, toVnIso } from "@jars/core";
import { breakpoints, radius, spacing } from "@jars/ui";
import {
  CALC_FAILURE_MESSAGE,
  CalcKeypad,
  calcKeyHeight,
  formatExpression,
  Input,
  PageTransition,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { useCreateLoan, useLoans } from "../../data/queries";
import { DesktopShell } from "../../navigation/desktop-shell";
import type { FieldAnchor } from "../transaction-form/calendar-logic";
import {
  DateTimeFields,
  DateTimeOverlay,
  type PickerKind,
  type ViewRef,
} from "../transaction-form/date-time-fields";
import {
  directionLabel,
  formEffectText,
  type LoanFormState,
  personSuggestions,
  toLoanInput,
  validateLoanForm,
  vnd,
} from "./loans-logic";
import { useCalcInput } from "./use-calc-input";

const DIRECTIONS = ["lend", "borrow"] as const;

/**
 * Màn "Thêm khoản mượn" (V2MuonNoThem): Cho mượn | Đi vay, bàn phím tính giống form giao dịch,
 * gợi ý người đã dùng, hẹn trả tuỳ chọn.
 */
export function LoanFormScreen() {
  const params = useLocalSearchParams<{ direction?: string }>();
  const router = useRouter();
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const create = useCreateLoan();
  const loans = useLoans();

  const [nowVn] = useState(() => toVnIso(nowIso()));
  const [direction, setDirection] = useState<LoanFormState["direction"]>(
    params.direction === "borrow" ? "borrow" : "lend",
  );
  const [person, setPerson] = useState("");
  const [at, setAt] = useState(nowVn);
  const [dueText, setDueText] = useState("");
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<{
    kind: PickerKind;
    anchor: FieldAnchor;
  } | null>(null);
  const [rootHeight, setRootHeight] = useState(0);
  const rootRef = useRef<ViewRef>(null);

  const calc = useCalcInput("0", {
    active: overlay === null,
    onEnter: () => save(),
  });

  const state: LoanFormState = {
    direction,
    person,
    amount: calc.amount,
    occurredAt: at,
    dueText,
    note,
  };
  const issues = submitted ? validateLoanForm(state) : {};
  const suggestions = useMemo(
    () => personSuggestions(loans.data ?? [], person),
    [loans.data, person],
  );

  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/hu");

  function save() {
    setSubmitted(true);
    setSaveError(null);
    if (calc.failure) {
      setSaveError(CALC_FAILURE_MESSAGE[calc.failure]);
      return;
    }
    if (Object.keys(validateLoanForm(state)).length > 0) return;
    create.mutate(toLoanInput(state), {
      onSuccess: (d) => {
        showToast(`Đã thêm khoản ${vnd(state.amount)}`);
        router.replace(`/hu/muon-no/${d.id}`);
      },
      onError: (e) => setSaveError(userMessage(e)),
    });
  }

  const cardContent = (
    <KeyboardAvoidingView
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: wide ? palette.s1 : palette.bg,
      }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View
        ref={rootRef}
        collapsable={false}
        onLayout={(e) => setRootHeight(e.nativeEvent.layout.height)}
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
          paddingTop: wide ? 4 : insets.top,
        }}
      >
        <View
          style={{
            height: 64,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: spacing[4],
            paddingTop: 12,
            paddingBottom: 8,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={close}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.button,
              backgroundColor: palette.s1,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiIcon name="close" size={22} color="tx" />
          </Pressable>
          <UiText size={18} weight={700} accessibilityRole="header">
            Thêm khoản mượn
          </UiText>
          <View style={{ width: 44 }} />
        </View>

        <ScrollColumn
          bottom={{ gap: spacing[4] }}
          contentContainerStyle={{
            flexGrow: 1,
            gap: 10,
            paddingHorizontal: spacing[4],
          }}
        >
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Chiều"
            style={{
              flexDirection: "row",
              padding: 4,
              borderRadius: 14,
              backgroundColor: palette.s1,
              borderWidth: 1,
              borderColor: palette.bd,
            }}
          >
            {DIRECTIONS.map((d) => {
              const on = d === direction;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setDirection(d)}
                  style={{
                    flex: 1,
                    height: 40,
                    borderRadius: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    backgroundColor: on ? palette.s3 : "transparent",
                  }}
                >
                  <UiIcon
                    name={d === "lend" ? "call_made" : "call_received"}
                    size={18}
                    color={on ? "tx" : "tx3"}
                  />
                  <UiText size={15} weight={700} color={on ? "tx" : "tx3"}>
                    {directionLabel(d)}
                  </UiText>
                </Pressable>
              );
            })}
          </View>

          <View
            accessible
            accessibilityLabel={`Số tiền ${vnd(calc.amount)} đồng`}
            style={{
              flexGrow: 1,
              minHeight: 96,
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
            }}
          >
            <UiText size={15} weight={600} color="tx3" numberOfLines={1}>
              {formatExpression(calc.expr)}
            </UiText>
            <View
              style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}
            >
              <UiText
                size={44}
                lineHeight={54}
                weight={700}
                color={calc.failure ? "err" : "tx"}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                {vnd(calc.amount)}
              </UiText>
              <UiText size={22} weight={700} color="tx3">
                ₫
              </UiText>
            </View>
            <UiText size={12} weight={700} color="tx3">
              {formEffectText(direction, calc.amount)}
            </UiText>
            {calc.failure ? (
              <UiText size={13} weight={700} color="err">
                {CALC_FAILURE_MESSAGE[calc.failure]}
              </UiText>
            ) : null}
            {issues.amount ? (
              <UiText size={13} weight={700} color="err">
                {issues.amount}
              </UiText>
            ) : null}
          </View>

          <Input
            accessibilityLabel="Người"
            placeholder={direction === "lend" ? "Người mượn" : "Người cho vay"}
            value={person}
            onChangeText={setPerson}
            error={issues.person}
            autoCapitalize="words"
          />
          {suggestions.length > 0 ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 6,
              }}
            >
              <UiText size={12} weight={700} color="tx3">
                Đã dùng:
              </UiText>
              {suggestions.map((s) => (
                <Pressable
                  key={s.person}
                  accessibilityRole="button"
                  accessibilityLabel={`Chọn ${s.label}`}
                  onPress={() => setPerson(s.person)}
                  style={{
                    height: 30,
                    paddingHorizontal: 10,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: palette.bd,
                    backgroundColor: palette.s2,
                    justifyContent: "center",
                  }}
                >
                  <UiText size={13} weight={700}>
                    {s.label}
                  </UiText>
                </Pressable>
              ))}
            </View>
          ) : null}

          <DateTimeFields
            value={at}
            nowVnIso={nowVn}
            rootRef={rootRef}
            onOpen={(kind, anchor) => setOverlay({ kind, anchor })}
          />
          <Input
            accessibilityLabel="Hẹn trả, tuỳ chọn"
            placeholder="Hẹn trả (dd/mm/yyyy, tuỳ chọn)"
            value={dueText}
            onChangeText={setDueText}
            error={issues.due}
            keyboardType="numbers-and-punctuation"
          />
          <Input
            accessibilityLabel="Ghi chú"
            placeholder="Ghi chú"
            value={note}
            onChangeText={setNote}
          />
          {saveError ? (
            <UiText
              size={13}
              weight={700}
              color="err"
              accessibilityRole="alert"
            >
              {saveError}
            </UiText>
          ) : null}
        </ScrollColumn>

        <CalcKeypad
          onKey={calc.pressKey}
          onEquals={calc.equals}
          onSave={save}
          equalsDisabled={!calc.hasOp || calc.failure !== null}
          saveLabel="Lưu"
          saving={create.isPending}
          keyHeight={calcKeyHeight(windowHeight)}
          bottomInset={wide ? 12 : insets.bottom}
        />

        {overlay ? (
          <DateTimeOverlay
            kind={overlay.kind}
            anchor={overlay.anchor}
            rootHeight={rootHeight}
            value={at}
            nowVnIso={nowVn}
            onChange={setAt}
            onSwitch={(kind) => setOverlay((o) => (o ? { ...o, kind } : o))}
            onClose={() => setOverlay(null)}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );

  if (wide) {
    return (
      <DesktopShell>
        <Stack.Screen options={{ headerShown: false }} />
        <PageTransition
          variant="route-modal"
          wide
          style={{
            flex: 1,
            minHeight: 0,
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <View
            style={{
              flex: 1,
              minHeight: 0,
              width: "100%",
              maxWidth: 480,
              maxHeight: Math.min(windowHeight - 48, 860),
              borderRadius: 24,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: palette.s1,
              overflow: "hidden",
            }}
          >
            {cardContent}
          </View>
        </PageTransition>
      </DesktopShell>
    );
  }

  return (
    <PageTransition
      variant="route-modal"
      style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      {cardContent}
    </PageTransition>
  );
}
