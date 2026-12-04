import { formatQtyMilli } from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { type ComponentRef, useRef } from "react";
import { TextInput, View } from "react-native";
import { useFont } from "../../fonts/font-provider";
import { mixHex } from "../jars/jar-shared";
import {
  exactPieceCount,
  formatSilverHeldNote,
  SILVER_SPECS,
  type SilverProduct,
} from "./investment-silver-logic";
import type { InvestmentFormController } from "./use-investment-form";

/** Ô Số lượng bạc: thỏi/miếng (> 1 lượng) hoặc lượng + phần lẻ 0,1 (1 lượng). */
export function InvestmentSilverQtyField({
  f,
}: {
  f: InvestmentFormController;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const spec = SILVER_SPECS[f.product as SilverProduct];
  const pieceCount = exactPieceCount(spec.product, f.qtyMilli ?? 0);
  const showPieceDisplay =
    spec.isPiece && !f.editingLuong && pieceCount !== null;
  const heldNote =
    f.mode === "ban"
      ? formatSilverHeldNote(spec.product, f.availableHeldMilli)
      : "";
  const firstRow = f.tenthOptions.slice(0, 5);
  const secondRow = f.tenthOptions.slice(5, 10);

  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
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
          Số lượng
        </UiText>
        {heldNote ? (
          <UiText size={12} weight={700} color="tx3" numberOfLines={1}>
            {heldNote}
          </UiText>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Bớt 1 ${spec.isPiece ? spec.pieceUnit : "lượng"}`}
          onPress={() => f.handleStep(-1)}
          style={({ pressed }) => ({
            width: 52,
            height: 52,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: pressed ? palette.s2 : palette.s1,
            alignItems: "center",
            justifyContent: "center",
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
              minWidth: 0,
              height: 52,
              borderRadius: 14,
              borderWidth: 1,
              borderColor:
                f.submitted && f.formIssues.qty ? palette.err : palette.bd,
              backgroundColor: palette.s1,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 10,
            }}
          >
            <View style={{ alignItems: "center", justifyContent: "center" }}>
              <View
                style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}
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
                <UiIcon name="edit" size={16} color="tx3" />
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
              minWidth: 0,
              height: 52,
              borderRadius: 14,
              borderWidth: 1,
              borderColor:
                f.submitted && f.formIssues.qty ? palette.err : palette.bd,
              backgroundColor: palette.s1,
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
                  fontSize: 22,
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
              <UiIcon name="edit" size={16} color="tx3" />
            </View>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Thêm 1 ${spec.isPiece ? spec.pieceUnit : "lượng"}`}
          onPress={() => f.handleStep(1)}
          style={({ pressed }) => ({
            width: 52,
            height: 52,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: pressed ? palette.s2 : palette.s1,
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <UiIcon name="add" size={22} color="tx" />
        </Pressable>
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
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
              paddingHorizontal: 6,
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: chip.selected ? palette.acc : palette.bd,
              backgroundColor: chip.selected
                ? mixHex(palette.acc, palette.s1, 0.12)
                : palette.s1,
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

      {!spec.isPiece ? (
        <>
          <UiText size={12} weight={700} color="tx3" style={{ marginTop: 2 }}>
            Phần lẻ (lượng)
          </UiText>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Phần lẻ của lượng"
            style={{ gap: 6 }}
          >
            {[firstRow, secondRow].map((row) => (
              <View
                key={row[0]?.tenth ?? "row"}
                style={{ flexDirection: "row", gap: 6 }}
              >
                {row.map((item) => (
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
                      minHeight: 44,
                      borderRadius: 12,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: item.selected ? 2 : 1,
                      borderColor: item.selected ? palette.acc : palette.bd,
                      backgroundColor: item.selected
                        ? mixHex(palette.acc, palette.s1, 0.12)
                        : palette.s1,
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
            ))}
          </View>
        </>
      ) : null}

      <UiText size={11} weight={600} color="tx3">
        {spec.isPiece
          ? `− / + đổi 1 ${spec.pieceUnit} (= ${formatQtyMilli(spec.pieceMilli, "silver")}). Bấm vào số để gõ theo lượng nếu mua/bán lẻ, vd 13,5.`
          : "− / + đổi 1 lượng, giữ phần lẻ. Bấm vào số để gõ, vd 1,5 · 2,3."}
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
