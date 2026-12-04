import type { JarView } from "@jars/core";
import { breakpoints } from "@jars/ui";
import {
  amountFontSize,
  Button,
  CALC_FAILURE_MESSAGE,
  CalcKeypad,
  CategoryIcon,
  calcKeyHeight,
  formatExpression,
  Input,
  Pressable,
  ResponsiveSheet,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useMemo, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { useJars, useTransferBetweenJars } from "../../data/queries";
import { useCalcInput } from "../loans/use-calc-input";
import { mixHex, resolveJarVisual, vnd } from "./jar-shared";
import { buildTransferPreview } from "./jar-transfer-logic";

export interface JarTransferScreenProps {
  initialFrom?: string | undefined;
  initialTo?: string | undefined;
  initialAmount?: number | undefined;
  initialNote?: string | undefined;
  onClose: () => void;
}

/** Màn chuyển tiền giữa các hũ (`V2HuChuyen.dc.html`). */
export function JarTransferScreen({
  initialFrom,
  initialTo,
  initialAmount,
  initialNote,
  onClose,
}: JarTransferScreenProps) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  const jarsQuery = useJars();
  const transfer = useTransferBetweenJars();

  const allJars = useMemo(() => {
    const out: JarView[] = [];
    for (const j of jarsQuery.data?.jars ?? []) {
      out.push(j);
      for (const c of j.children) out.push(c);
    }
    return out;
  }, [jarsQuery.data?.jars]);

  const [fromId, setFromId] = useState<string>(
    () => initialFrom ?? allJars[0]?.id ?? "",
  );
  const [toId, setToId] = useState<string>(
    () =>
      initialTo ??
      allJars.find((j) => j.id !== (initialFrom ?? allJars[0]?.id))?.id ??
      "",
  );
  const [note, setNote] = useState(() => (initialNote ?? "").slice(0, 200));
  const [picking, setPicking] = useState<"from" | "to" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const effectiveFromId =
    allJars.find((j) => j.id === fromId)?.id ?? allJars[0]?.id ?? "";
  const effectiveToId =
    allJars.find((j) => j.id === toId && j.id !== effectiveFromId)?.id ??
    allJars.find((j) => j.id !== effectiveFromId)?.id ??
    "";

  const fromJar = allJars.find((j) => j.id === effectiveFromId) ?? null;
  const toJar = allJars.find((j) => j.id === effectiveToId) ?? null;

  const calc = useCalcInput(
    initialAmount && initialAmount > 0 ? String(initialAmount) : "0",
    { active: picking === null, onEnter: () => submit() },
  );

  const preview = buildTransferPreview({
    fromJar,
    toJar,
    amount: calc.amount,
  });

  const swap = () => {
    setFromId(effectiveToId);
    setToId(effectiveFromId);
  };

  function submit() {
    setError(null);
    if (calc.failure) {
      setError(CALC_FAILURE_MESSAGE[calc.failure]);
      return;
    }
    if (preview.error || !fromJar || !toJar) {
      setError(preview.error ?? "Chọn hai hũ để chuyển.");
      return;
    }
    transfer.mutate(
      {
        fromJarId: fromJar.id,
        toJarId: toJar.id,
        amount: calc.amount,
        note: note.trim() || null,
      },
      {
        onSuccess: () => {
          showToast({
            message: `Đã chuyển ${vnd(calc.amount)} từ ${fromJar.name} sang ${toJar.name}`,
            tone: "success",
          });
          onClose();
        },
        onError: (e) => setError(userMessage(e)),
      },
    );
  }

  const renderEndpoint = (
    role: "from" | "to",
    label: string,
    jar: JarView | null,
    after: number,
  ) => {
    const visual = jar
      ? resolveJarVisual(jar, palette.acc)
      : { icon: "savings", color: palette.acc };
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} ${jar?.name ?? "chưa chọn"}`}
        onPress={() => setPicking(role)}
        style={({ pressed }) => ({
          minHeight: 60,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: palette.bd,
          backgroundColor: pressed ? palette.s2 : palette.s1,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 12,
          paddingVertical: 8,
        })}
      >
        <UiText size={12} weight={700} color="tx3" style={{ width: 32 }}>
          {label}
        </UiText>
        <CategoryIcon icon={visual.icon} color={visual.color} size="sm" />
        <View style={{ flex: 1, minWidth: 0, paddingRight: 44 }}>
          <UiText size={15} weight={700} numberOfLines={1}>
            {jar?.name ?? "Chọn hũ"}
          </UiText>
          {jar ? (
            <UiText size={12} weight={700} color="tx3">
              {`${vnd(jar.balance)} `}
              <UiText
                size={12}
                weight={700}
                color={after < 0 ? "warn" : role === "to" ? "inc" : "tx2"}
              >
                {`→ ${vnd(after)}`}
              </UiText>
            </UiText>
          ) : null}
        </View>
        <UiIcon name="expand_more" size={20} color="tx3" />
      </Pressable>
    );
  };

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
          Chuyển giữa các hũ
        </UiText>
        <View style={{ width: 44 }} />
      </View>

      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: 16,
          gap: 10,
          paddingBottom: 12,
          flexGrow: 1,
        }}
      >
        <View style={{ position: "relative", gap: 6 }}>
          {renderEndpoint("from", "Từ", fromJar, preview.fromAfter)}
          {renderEndpoint("to", "Sang", toJar, preview.toAfter)}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đổi chiều"
            onPress={swap}
            style={{
              position: "absolute",
              right: 52,
              top: "50%",
              marginTop: -20,
              width: 40,
              height: 40,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: palette.s3,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiIcon name="swap_vert" size={20} color="tx" />
          </Pressable>
        </View>

        <View
          style={{
            flexGrow: 1,
            minHeight: 84,
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          {calc.hasOp ? (
            <UiText size={14} weight={600} color="tx3">
              {formatExpression(calc.expr)}
            </UiText>
          ) : null}
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "baseline",
              gap: 4,
            }}
          >
            <UiText
              size={Math.min(42, amountFontSize(vnd(calc.amount).length))}
              lineHeight={Math.round(
                Math.min(42, amountFontSize(vnd(calc.amount).length)) * 1.18,
              )}
              weight={700}
            >
              {vnd(calc.amount)}
            </UiText>
            <UiText size={22} weight={700} color="tx3">
              ₫
            </UiText>
          </View>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 6,
            }}
          >
            {preview.quickOptions.map((q) => {
              const on = q.amount === calc.amount && !calc.hasOp;
              return (
                <Pressable
                  key={q.label}
                  accessibilityRole="button"
                  onPress={() => calc.setExpr(String(q.amount))}
                  style={{
                    height: 32,
                    paddingHorizontal: 10,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: on ? palette.acc : palette.bd,
                    backgroundColor: on
                      ? mixHex(palette.acc, palette.s1, 0.14)
                      : palette.s1,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UiText size={12} weight={700} color={on ? "tx" : "tx2"}>
                    {q.label}
                  </UiText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Input
          placeholder="Ghi chú (tuỳ chọn)"
          value={note}
          onChangeText={setNote}
          maxLength={200}
        />

        {error ? (
          <UiText size={13} weight={700} color="err" accessibilityRole="alert">
            {error}
          </UiText>
        ) : null}
      </ScrollColumn>

      {wide ? (
        <View style={{ padding: 16 }}>
          <Button
            label={`Chuyển ${vnd(calc.amount)}`}
            iconName="swap_horiz"
            fullWidth
            loading={transfer.isPending}
            disabled={Boolean(preview.error)}
            onPress={submit}
          />
        </View>
      ) : (
        <CalcKeypad
          onKey={calc.pressKey}
          onEquals={calc.equals}
          onSave={submit}
          equalsDisabled={!calc.hasOp || calc.failure !== null}
          saveLabel={`Chuyển ${vnd(calc.amount)}`}
          saving={transfer.isPending}
          keyHeight={calcKeyHeight(windowHeight)}
          bottomInset={insets.bottom}
        />
      )}

      <ResponsiveSheet
        visible={picking !== null}
        onClose={() => setPicking(null)}
        title={picking === "from" ? "Chuyển từ hũ" : "Chuyển sang hũ"}
        size="sm"
        contentStyle={{ maxHeight: "80%" }}
      >
        <ScrollColumn
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 18 }}
        >
          {allJars.map((j, idx) => {
            const otherId =
              picking === "from" ? effectiveToId : effectiveFromId;
            const curId = picking === "from" ? effectiveFromId : effectiveToId;
            const disabled = j.id === otherId;
            const selected = j.id === curId;
            const visual = resolveJarVisual(j, palette.acc);
            return (
              <Pressable
                key={j.id}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => {
                  if (picking === "from") setFromId(j.id);
                  else setToId(j.id);
                  setPicking(null);
                }}
                style={{
                  minHeight: 52,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingVertical: 8,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: palette.bd,
                  opacity: disabled ? 0.4 : 1,
                }}
              >
                <CategoryIcon
                  icon={visual.icon}
                  color={visual.color}
                  size="xs"
                  style={{ width: 34, height: 34, borderRadius: 11 }}
                />
                <UiText size={15} weight={700} style={{ flex: 1 }}>
                  {j.name}
                </UiText>
                <UiText
                  size={14}
                  weight={700}
                  color={j.balance < 0 ? "warn" : "tx2"}
                >
                  {vnd(j.balance)}
                </UiText>
                {selected ? (
                  <UiIcon name="check" size={20} color="acc" />
                ) : (
                  <View style={{ width: 20 }} />
                )}
              </Pressable>
            );
          })}
        </ScrollColumn>
      </ResponsiveSheet>
    </View>
  );
}
