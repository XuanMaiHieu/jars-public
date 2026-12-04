import { formatQtyMilli } from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import type { ComponentRef, RefObject } from "react";
import { TextInput, View, type ViewStyle } from "react-native";
import { useFont } from "../../fonts/font-provider";
import { mixHex } from "../jars/jar-shared";
import {
  exactPieceCount,
  formatSilverHeldNote,
  SILVER_SPECS,
  type SilverProduct,
} from "./investments-logic";
import type { InvestmentFormController } from "./use-investment-form";

/** Khối nhập số lượng cho bạc (miếng/thỏi hoặc lượng) trên desktop. */
export function InvestmentFormDesktopSilverQty({
  f,
  inputRef,
  cardStyle,
}: {
  f: InvestmentFormController;
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  cardStyle: ViewStyle;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  const spec = SILVER_SPECS[f.product as SilverProduct];
  const pieceCount = exactPieceCount(spec.product, f.qtyMilli ?? 0);
  const showPieceDisplay =
    spec.isPiece && !f.editingLuong && pieceCount !== null;
  const heldNote =
    f.mode === "ban"
      ? formatSilverHeldNote(spec.product, f.availableHeldMilli)
      : "";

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
          Số lượng
        </UiText>
        {heldNote ? (
          <UiText size={13} weight={700} color="tx3">
            {heldNote}
          </UiText>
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
          accessibilityLabel={`Bớt 1 ${spec.isPiece ? spec.pieceUnit : "lượng"}`}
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
        {showPieceDisplay && pieceCount !== null ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Số lượng, gõ được số lẻ theo lượng"
            onPress={() => {
              f.setEditingLuong(true);
              setTimeout(() => inputRef.current?.focus(), 20);
            }}
            style={{
              flex: 1,
              minWidth: 140,
              height: 52,
              borderRadius: 14,
              borderWidth: 2,
              borderColor:
                f.submitted && f.formIssues.qty ? palette.err : palette.acc,
              backgroundColor: palette.s2,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 10,
            }}
          >
            <View style={{ alignItems: "center", justifyContent: "center" }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "baseline",
                  gap: 6,
                }}
              >
                <UiText
                  size={22}
                  weight={700}
                  lineHeight={26}
                  numberOfLines={1}
                >
                  {String(pieceCount)}
                </UiText>
                <UiText size={15} weight={700} color="tx3">
                  {spec.pieceUnit}
                </UiText>
              </View>
              <UiText size={11} weight={700} color="tx3" numberOfLines={1}>
                {`= ${formatQtyMilli(f.qtyMilli ?? 0, "silver")}`}
              </UiText>
            </View>
          </Pressable>
        ) : (
          <View
            style={{
              flex: 1,
              minWidth: 140,
              height: 52,
              borderRadius: 14,
              borderWidth: 2,
              borderColor:
                f.submitted && f.formIssues.qty ? palette.err : palette.acc,
              backgroundColor: palette.s2,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 10,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                width: "100%",
                minWidth: 0,
              }}
            >
              <TextInput
                ref={inputRef}
                accessibilityLabel="Số lượng"
                value={f.qtyText}
                onChangeText={f.handleQtyChange}
                onBlur={() => f.setEditingLuong(false)}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={palette.tx3}
                selectTextOnFocus
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 44,
                  textAlign: "center",
                  fontSize: 24,
                  color: palette.tx,
                  fontFamily: font.familyFor(700),
                }}
              />
              <UiText
                size={15}
                weight={700}
                color="tx3"
                style={{ flexShrink: 0 }}
              >
                lượng
              </UiText>
            </View>
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Thêm 1 ${spec.isPiece ? spec.pieceUnit : "lượng"}`}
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
              accessibilityLabel={`Chọn ${chip.label}`}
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
      {!spec.isPiece ? (
        <>
          <UiText size={12} weight={700} color="tx3">
            Phần lẻ (lượng)
          </UiText>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Phần lẻ của lượng"
            style={{ flexDirection: "row", gap: 6, minWidth: 0 }}
          >
            {f.tenthOptions.map((item) => (
              <Pressable
                key={item.tenth}
                accessibilityRole="radio"
                accessibilityLabel={
                  item.tenth === 0
                    ? "Số lượng chẵn"
                    : `Phần lẻ ${item.label} lượng`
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
                <UiText
                  size={14}
                  weight={700}
                  color={item.selected ? "tx" : "tx2"}
                >
                  {item.label}
                </UiText>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      <UiText size={11} weight={600} color="tx3">
        {spec.isPiece
          ? `− / + hoặc phím ↑ ↓ đổi 1 ${spec.pieceUnit} (= ${formatQtyMilli(spec.pieceMilli, "silver")}). Bấm vào số để gõ theo lượng.`
          : "Gõ thẳng số lượng (1,5 · 2,3) — − / + hoặc phím ↑ ↓ đổi 1 lượng, giữ phần lẻ."}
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
