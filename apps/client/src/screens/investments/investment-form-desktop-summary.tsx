import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { Platform, View } from "react-native";
import type { InvestmentFormController } from "./use-investment-form";

export function InvestmentFormDesktopSummary({
  f,
}: {
  f: InvestmentFormController;
}) {
  const { palette } = useJarsUi();
  const cardStyle = {
    padding: 20,
    borderRadius: 22,
    backgroundColor: palette.s1,
    borderWidth: 1,
    borderColor: palette.bd,
    gap: 14,
  } as const;
  return (
    <View
      accessibilityLabel="Tóm tắt"
      style={{
        width: 360,
        flexShrink: 0,
        gap: 14,
        ...(Platform.OS === "web"
          ? ({ position: "sticky", top: 24 } as unknown as Record<
              string,
              unknown
            >)
          : null),
      }}
    >
      <View style={cardStyle}>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
        >
          Tóm tắt
        </UiText>
        <View style={{ gap: 2 }}>
          <UiText size={13} weight={700} color="tx3">
            {f.tradeSummary.formulaText}
          </UiText>
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              gap: 4,
              minWidth: 0,
            }}
          >
            <UiText
              size={30}
              lineHeight={36}
              weight={700}
              color={f.tradeSummary.totalColor}
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {f.tradeSummary.totalSignedText}
            </UiText>
            <UiText
              size={16}
              weight={700}
              color="tx3"
              style={{ flexShrink: 0 }}
            >
              ₫
            </UiText>
          </View>
        </View>
        {f.tradeSummary.editComparison ? (
          <View
            style={{
              gap: 6,
              paddingVertical: 12,
              paddingHorizontal: 14,
              borderRadius: 14,
              backgroundColor: palette.s2,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <UiText size={13} weight={700} color="tx3">
                Bản cũ
              </UiText>
              <UiText size={13} weight={700} color="tx3">
                {f.tradeSummary.editComparison.oldText}
              </UiText>
            </View>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <UiText size={13} weight={700}>
                Bản mới
              </UiText>
              <UiText size={13} weight={700}>
                {f.tradeSummary.editComparison.newText}
              </UiText>
            </View>
          </View>
        ) : null}
        <View
          style={{
            borderRadius: 14,
            borderWidth: 1,
            borderColor: palette.bd,
            overflow: "hidden",
          }}
        >
          {f.tradeSummary.facts.map((fact, index) => (
            <View
              key={fact.key}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                paddingVertical: 10,
                paddingHorizontal: 14,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: palette.bd,
              }}
            >
              <UiText size={13} weight={700} color="tx3" style={{ flex: 1 }}>
                {fact.key}
              </UiText>
              <UiText size={13} weight={700}>
                {fact.from}
                {fact.to ? (
                  <UiText size={13} weight={700} color="tx3">
                    {" → "}
                    <UiText size={13} weight={700} color={fact.toColor}>
                      {fact.to}
                    </UiText>
                  </UiText>
                ) : null}
              </UiText>
            </View>
          ))}
        </View>
        <UiText size={11} weight={600} color="tx3" lineHeight={16}>
          {f.tradeSummary.footNote}
        </UiText>
        {f.saveError ? (
          <UiText size={13} weight={700} color="err" accessibilityRole="alert">
            {f.saveError}
          </UiText>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={f.ctaLabel}
          accessibilityState={{ disabled: !f.canSubmit }}
          disabled={!f.canSubmit}
          onPress={() => void f.handleSave()}
          style={({ pressed }) => ({
            minHeight: 52,
            borderRadius: 14,
            backgroundColor: f.canSubmit ? palette.acc : palette.s3,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed && f.canSubmit ? 0.88 : 1,
          })}
        >
          <UiText size={16} weight={700} color={f.canSubmit ? "accTx" : "tx3"}>
            {f.busy ? "Đang lưu…" : f.ctaLabel}
          </UiText>
        </Pressable>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {f.isEdit && f.editingEntry ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xoá giao dịch"
              onPress={() => f.setDeleteOpen(true)}
              style={({ pressed, hovered }) => ({
                flex: 1,
                minHeight: 44,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: palette.bd,
                backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              })}
            >
              <UiIcon name="delete" size={20} color="err" />
              <UiText size={14} weight={700} color="err">
                Xoá giao dịch
              </UiText>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Huỷ"
            onPress={f.close}
            style={({ pressed, hovered }) => ({
              flex: 1,
              minHeight: 44,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            })}
          >
            <UiText size={14} weight={700} color="tx2">
              Huỷ
            </UiText>
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: 6,
                backgroundColor: palette.s3,
              }}
            >
              <UiText size={11} weight={700} color="tx3">
                Esc
              </UiText>
            </View>
          </Pressable>
        </View>
        <UiText size={11} weight={700} color="tx3" align="center">
          Enter để lưu
        </UiText>
      </View>
    </View>
  );
}
