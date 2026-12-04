import type {
  IncomeRule,
  JarDetail,
  JarView,
  TransactionListItem,
} from "@jars/core";
import { breakpoints, JAR_GLYPH_COLOR, radius, SCRIM, spacing } from "@jars/ui";
import {
  dim,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
} from "@jars/ui/components";
import { useMemo } from "react";
import { Modal, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  buildLedgerDetailModel,
  type LedgerDetailAction,
} from "./jar-ledger-detail-logic";
import { heroJarAmountSize, mixHex, tint } from "./jar-shared";
import type { JarLedgerRow } from "./jars-logic";

export interface JarLedgerDetailSheetProps {
  visible: boolean;
  row: JarLedgerRow | null;
  jar: JarDetail;
  allJarsById: ReadonlyMap<string, JarView>;
  incomeTransactionsById?: ReadonlyMap<string, TransactionListItem>;
  incomeRules?: readonly IncomeRule[];
  onAction: (action: LedgerDetailAction) => void;
  onClose: () => void;
}

/** Sheet (mobile) / Dialog (desktop) Chi tiết biến động hũ (`V2HuBienDong.dc.html`). */
export function JarLedgerDetailSheet({
  visible,
  row,
  jar,
  allJarsById,
  incomeTransactionsById,
  incomeRules,
  onAction,
  onClose,
}: JarLedgerDetailSheetProps) {
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.desktop;
  useSheetEscapeDismiss(visible, onClose);

  const model = useMemo(() => {
    if (!row) return null;
    return buildLedgerDetailModel({
      row,
      jar,
      allJarsById,
      ...(incomeTransactionsById ? { incomeTransactionsById } : {}),
      ...(incomeRules ? { incomeRules } : {}),
      fallbackColor: palette.acc,
      neutralColor: palette.tx2,
      incomeColor: palette.inc,
    });
  }, [row, jar, allJarsById, incomeTransactionsById, incomeRules, palette]);

  if (!visible || !model) return null;

  const heroBg = model.heroIsCategory
    ? mixHex(model.heroColor, palette.s2, 0.22)
    : model.heroIsPositive
      ? mixHex(palette.inc, palette.s2, 0.18)
      : palette.s2;
  const heroFg = model.heroIsCategory
    ? model.heroColor
    : model.heroIsPositive
      ? palette.inc
      : palette.tx2;
  const amountSize = heroJarAmountSize(model.amountText, 32);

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
          accessibilityLabel="Chi tiết biến động"
          onStartShouldSetResponder={() => true}
          style={{
            width: wide ? 440 : "100%",
            maxHeight: "88%",
            borderTopLeftRadius: wide ? radius.dialog : 28,
            borderTopRightRadius: wide ? radius.dialog : 28,
            borderBottomLeftRadius: wide ? radius.dialog : 0,
            borderBottomRightRadius: wide ? radius.dialog : 0,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
            overflow: "hidden",
          }}
        >
          {!wide ? (
            <View
              style={{
                alignItems: "center",
                paddingTop: spacing[2],
                paddingBottom: 2,
              }}
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: radius.full,
                  backgroundColor: palette.s3,
                }}
              />
            </View>
          ) : null}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: wide ? spacing[4] : spacing[1],
              paddingRight: spacing[3],
              paddingLeft: spacing[5],
            }}
          >
            <UiText size={13} weight={700} color="tx3">
              {model.kindLabel}
            </UiText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              style={({ pressed }) => ({
                width: dim.touch,
                height: dim.touch,
                borderRadius: 14,
                backgroundColor: pressed ? palette.s2 : "transparent",
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <UiIcon name="close" size={22} color="tx2" />
            </Pressable>
          </View>

          <ScrollColumn
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{
              paddingHorizontal: spacing[5],
              paddingBottom: spacing[3],
              gap: spacing[4],
            }}
          >
            {/* Tiêu đề + số tiền */}
            <View
              style={{
                alignItems: "center",
                gap: spacing[2],
                paddingTop: spacing[1],
              }}
            >
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 17,
                  backgroundColor: heroBg,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <UiIcon name={model.heroIcon} size={28} color={heroFg} />
              </View>
              <UiText size={17} weight={700} align="center">
                {model.title}
              </UiText>
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  alignItems: "baseline",
                  justifyContent: "center",
                  gap: 2,
                }}
              >
                <UiText
                  size={amountSize}
                  lineHeight={Math.round(amountSize * 1.18)}
                  weight={700}
                  color={model.amountTone}
                >
                  {model.amountText}
                </UiText>
                <UiText size={18} weight={700} color={model.amountTone}>
                  {" ₫"}
                </UiText>
              </View>
              <UiText size={13} weight={700} color="tx3" align="center">
                {model.whenText}
              </UiText>
            </View>

            {/* Luồng tiền */}
            <View
              accessibilityLabel="Luồng tiền"
              style={{
                borderRadius: 18,
                backgroundColor: palette.s2,
                overflow: "hidden",
              }}
            >
              {model.flow.map((f, idx) => (
                <View
                  key={`${f.role}-${f.name}`}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing[3],
                    paddingVertical: spacing[3],
                    paddingHorizontal: 14,
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: palette.bd,
                  }}
                >
                  <UiText
                    size={11}
                    weight={700}
                    color="tx3"
                    style={{ width: 32 }}
                  >
                    {f.role}
                  </UiText>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 11,
                      backgroundColor: f.color,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <UiIcon name={f.icon} size={19} color={JAR_GLYPH_COLOR} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <UiText size={14} weight={700} numberOfLines={1}>
                      {f.name}
                    </UiText>
                    {f.beforeText ? (
                      <UiText size={12} weight={700} color="tx3">
                        {f.beforeText}
                        {f.afterText ? (
                          <UiText size={12} weight={700} color={f.afterTone}>
                            {` → ${f.afterText}`}
                          </UiText>
                        ) : null}
                      </UiText>
                    ) : null}
                  </View>
                  {f.deltaText ? (
                    <UiText size={14} weight={700} color={f.deltaTone}>
                      {f.deltaText}
                    </UiText>
                  ) : null}
                </View>
              ))}
            </View>

            {/* Bảng chia vào các hũ (allocate / seed) */}
            {model.splitTitle && model.split.length > 0 ? (
              <View accessibilityLabel={model.splitTitle} style={{ gap: 8 }}>
                <UiText size={13} weight={700} color="tx2">
                  {model.splitTitle}
                </UiText>
                <View
                  style={{
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: palette.bd,
                    overflow: "hidden",
                  }}
                >
                  {model.split.map((s, idx) => (
                    <View
                      key={s.jarId}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        paddingVertical: 9,
                        paddingHorizontal: 14,
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: palette.bd,
                        backgroundColor: s.isCurrent
                          ? tint(palette.inc, 0.1)
                          : "transparent",
                      }}
                    >
                      <View
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 5,
                          backgroundColor: s.color,
                        }}
                      />
                      <UiText
                        size={14}
                        weight={700}
                        color={s.isCurrent ? "tx" : "tx2"}
                        style={{ flex: 1, minWidth: 0 }}
                        numberOfLines={1}
                      >
                        {s.name}
                      </UiText>
                      {s.ruleText ? (
                        <UiText size={12} weight={700} color="tx3">
                          {s.ruleText}
                        </UiText>
                      ) : null}
                      <UiText
                        size={14}
                        weight={700}
                        color={s.isCurrent ? "tx" : "tx2"}
                        align="right"
                        style={{ minWidth: 86 }}
                      >
                        {s.amountText}
                      </UiText>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Ghi chú đầy đủ (không cắt) */}
            {model.note ? (
              <View style={{ gap: 6 }}>
                <UiText size={13} weight={700} color="tx2">
                  Ghi chú
                </UiText>
                <View
                  style={{
                    paddingVertical: spacing[3],
                    paddingHorizontal: 14,
                    borderRadius: 16,
                    backgroundColor: palette.s2,
                  }}
                >
                  <UiText size={14} lineHeight={20} weight={600}>
                    {model.note}
                  </UiText>
                </View>
              </View>
            ) : null}

            {/* Thông tin */}
            <View
              style={{
                borderRadius: 18,
                borderWidth: 1,
                borderColor: palette.bd,
                overflow: "hidden",
              }}
            >
              {model.facts.map((fact, idx) => (
                <View
                  key={fact.label}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: spacing[4],
                    paddingVertical: 11,
                    paddingHorizontal: 14,
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: palette.bd,
                  }}
                >
                  <UiText size={13} weight={700} color="tx3">
                    {fact.label}
                  </UiText>
                  <UiText
                    size={13}
                    weight={700}
                    align="right"
                    style={{ flexShrink: 1 }}
                  >
                    {fact.value}
                  </UiText>
                </View>
              ))}
            </View>
          </ScrollColumn>

          {/* Hành động */}
          <View
            style={{
              flexDirection: "row",
              gap: 10,
              paddingTop: spacing[3],
              paddingHorizontal: spacing[5],
              paddingBottom: wide
                ? spacing[5]
                : Math.max(spacing[6], insets.bottom + spacing[3]),
              borderTopWidth: 1,
              borderTopColor: palette.bd,
            }}
          >
            {model.actions.map((act) => {
              const primary = act.tone === "primary";
              return (
                <Pressable
                  key={`${act.kind}-${act.label}`}
                  accessibilityRole="button"
                  accessibilityLabel={act.label}
                  onPress={() => onAction(act)}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: Math.max(dim.touch, 48),
                    paddingHorizontal: spacing[3],
                    borderRadius: radius.button,
                    borderWidth: 1,
                    borderColor: primary ? palette.acc : palette.bd,
                    backgroundColor: primary
                      ? pressed
                        ? tint(palette.acc, 0.85)
                        : palette.acc
                      : pressed
                        ? palette.s3
                        : palette.s2,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: spacing[2],
                  })}
                >
                  <UiIcon
                    name={act.icon}
                    size={20}
                    color={primary ? "accTx" : "tx"}
                  />
                  <UiText
                    size={15}
                    weight={700}
                    color={primary ? "accTx" : "tx"}
                    numberOfLines={1}
                  >
                    {act.label}
                  </UiText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Pressable>
    </Modal>
  );
}
