import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import type { ComponentRef, RefObject } from "react";
import { TextInput, View } from "react-native";
import { useFont } from "../../fonts/font-provider";
import { mixHex } from "../jars/jar-shared";
import { InvestmentFormDesktopSilverQty } from "./investment-form-desktop-silver-qty";
import { formatChiQty } from "./investments-logic";
import type { InvestmentFormController } from "./use-investment-form";

export function InvestmentFormDesktopQty({
  f,
  inputRef,
}: {
  f: InvestmentFormController;
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  const cardStyle = {
    padding: 20,
    borderRadius: 22,
    backgroundColor: palette.s1,
    borderWidth: 1,
    borderColor: palette.bd,
    gap: 12,
  } as const;

  if (f.asset === "silver") {
    return (
      <InvestmentFormDesktopSilverQty
        f={f}
        inputRef={inputRef}
        cardStyle={cardStyle}
      />
    );
  }

  return (
    <View style={cardStyle}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
        }}
      >
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
        >
          Số chỉ
        </UiText>
        {f.mode === "ban" ? (
          <UiText
            size={13}
            weight={700}
            color="tx3"
          >{`Đang giữ ${formatChiQty(f.availableHeldMilli)} chỉ`}</UiText>
        ) : null}
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minWidth: 0,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bớt 1 chỉ"
          onPress={() => f.handleStep(-1)}
          style={({ pressed, hovered }) => ({
            width: 52,
            height: 52,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: pressed || hovered ? palette.s3 : palette.s2,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          })}
        >
          <UiIcon name="remove" size={22} color="tx" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nhập số chỉ"
          onPress={() => inputRef.current?.focus()}
          style={{
            flex: 1,
            minWidth: 120,
            height: 52,
            borderRadius: 14,
            borderWidth: 2,
            borderColor:
              f.submitted && f.formIssues.qty ? palette.err : palette.acc,
            backgroundColor: palette.s2,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 10,
            gap: 6,
          }}
        >
          <TextInput
            ref={inputRef}
            accessibilityLabel="Số chỉ"
            value={f.qtyText}
            onChangeText={f.handleQtyChange}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={palette.tx3}
            selectTextOnFocus
            style={{
              flex: 1,
              minWidth: 0,
              maxWidth: 110,
              minHeight: 44,
              textAlign: "center",
              fontSize: 26,
              color: palette.tx,
              fontFamily: font.familyFor(700),
            }}
          />
          <UiText size={15} weight={700} color="tx3" style={{ flexShrink: 0 }}>
            chỉ
          </UiText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thêm 1 chỉ"
          onPress={() => f.handleStep(1)}
          style={({ pressed, hovered }) => ({
            width: 52,
            height: 52,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: pressed || hovered ? palette.s3 : palette.s2,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          })}
        >
          <UiIcon name="add" size={22} color="tx" />
        </Pressable>
        <View style={{ flex: 1.35, minWidth: 0, flexDirection: "row", gap: 8 }}>
          {f.quickChips.map((chip) => (
            <Pressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityLabel={`Chọn ${chip.label} chỉ`}
              accessibilityState={{
                selected: chip.selected,
                disabled: chip.disabled,
              }}
              disabled={chip.disabled}
              onPress={() => f.handleChipSelect(chip.qtyMilli)}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                paddingHorizontal: 8,
                borderRadius: 999,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: chip.selected ? palette.acc : palette.bd,
                backgroundColor: chip.selected
                  ? mixHex(palette.acc, palette.s1, 0.12)
                  : palette.s2,
                opacity: chip.disabled ? 0.4 : 1,
              }}
            >
              <UiText
                size={14}
                weight={700}
                color={chip.selected ? "tx" : "tx2"}
                numberOfLines={1}
              >
                {chip.label}
              </UiText>
            </Pressable>
          ))}
        </View>
      </View>
      <UiText size={12} weight={700} color="tx3">
        Phần lẻ
      </UiText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Phần lẻ của chỉ"
        style={{ flexDirection: "row", gap: 6, minWidth: 0 }}
      >
        {f.tenthOptions.map((item) => (
          <Pressable
            key={item.tenth}
            accessibilityRole="radio"
            accessibilityLabel={
              item.tenth === 0 ? "Số chỉ chẵn" : `Phần lẻ ${item.label} chỉ`
            }
            accessibilityState={{
              checked: item.selected,
              disabled: item.disabled,
            }}
            disabled={item.disabled}
            onPress={() => f.handleTenthSelect(item.tenth)}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: item.selected ? 2 : 1,
              borderColor: item.selected ? palette.acc : palette.bd,
              backgroundColor: item.selected
                ? mixHex(palette.acc, palette.s1, 0.12)
                : palette.s2,
              opacity: item.disabled ? 0.4 : 1,
            }}
          >
            <UiText size={14} weight={700} color={item.selected ? "tx" : "tx2"}>
              {item.label}
            </UiText>
          </Pressable>
        ))}
      </View>
      <UiText size={11} weight={600} color="tx3">
        Gõ thẳng số chỉ (1,1 · 2,5 · 0,3) — ô số chỉ được chọn sẵn khi mở trang.
        − / + hoặc phím ↑ ↓ đổi 1 chỉ, giữ phần lẻ.
      </UiText>
      {f.submitted && f.formIssues.qty ? (
        <UiText size={12} weight={700} color="err" accessibilityRole="alert">
          {f.formIssues.qty}
        </UiText>
      ) : null}
      {f.isFormSeeded && f.formIssues.oversell ? (
        <UiText size={12} weight={700} color="err" accessibilityRole="alert">
          {f.formIssues.oversell}
        </UiText>
      ) : null}
    </View>
  );
}
