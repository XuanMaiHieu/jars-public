import {
  INVESTMENT_PRODUCT_LABEL,
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentProduct,
  type InvestmentProvider,
  type InvestmentView,
} from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { type ComponentRef, useRef } from "react";
import { TextInput, View } from "react-native";
import type { PriceResult } from "../../data/price-api";
import { useFont } from "../../fonts/font-provider";
import { mixHex } from "../jars/jar-shared";
import {
  formatChiQty,
  type InvestmentFormIssues,
  PRODUCT_ICON,
  PRODUCTS,
  pickQuoteForPosition,
  type QtyChipModel,
  type TenthChipModel,
  vnd,
} from "./investments-logic";

export { InvestmentMoneyFields } from "./investment-form-money";

const MODES = ["mua", "ban"] as const;

export function InvestmentModeSwitch({
  mode,
  onSelect,
}: {
  mode: "mua" | "ban";
  onSelect: (m: "mua" | "ban") => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Mua hoặc bán"
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 14,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
      }}
    >
      {MODES.map((m) => {
        const on = m === mode;
        return (
          <Pressable
            key={m}
            accessibilityRole="tab"
            accessibilityLabel={m === "mua" ? "Mua" : "Bán"}
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(m)}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: on ? palette.s3 : "transparent",
            }}
          >
            <UiText size={15} weight={700} color={on ? "tx" : "tx3"}>
              {m === "mua" ? "Mua" : "Bán"}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function InvestmentTargetFields({
  mode,
  product,
  provider,
  isEdit,
  positions,
  quotes,
  onSelectProduct,
  onOpenShopSheet,
}: {
  mode: "mua" | "ban";
  product: InvestmentProduct;
  provider: InvestmentProvider;
  isEdit: boolean;
  positions: readonly InvestmentView[];
  quotes: readonly PriceResult[];
  onSelectProduct: (p: InvestmentProduct) => void;
  onOpenShopSheet: () => void;
}) {
  const { palette } = useJarsUi();

  const productNote = (p: InvestmentProduct) => {
    if (mode === "ban") {
      const held =
        positions.find((pos) => pos.product === p && pos.provider === provider)
          ?.heldMilli ?? 0;
      return held > 0 ? `đang giữ ${formatChiQty(held)} chỉ` : "chưa có";
    }
    const q = pickQuoteForPosition(quotes, positions, provider, p);
    return q ? `bán ra ${vnd(q.sell)}` : "chưa có giá";
  };

  return (
    <View style={{ gap: 8 }}>
      <UiText size={12} weight={700} color="tx3" uppercase letterSpacing={0.5}>
        Sản phẩm
      </UiText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Sản phẩm"
        style={{ flexDirection: "row", gap: 8 }}
      >
        {PRODUCTS.map((p) => {
          const on = p === product;
          return (
            <Pressable
              key={p}
              accessibilityRole="radio"
              accessibilityLabel={INVESTMENT_PRODUCT_LABEL[p]}
              accessibilityState={{ checked: on, disabled: isEdit }}
              disabled={isEdit}
              onPress={() => onSelectProduct(p)}
              style={{
                flex: 1,
                minHeight: 54,
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 14,
                borderWidth: on ? 2 : 1,
                borderColor: on ? palette.acc : palette.bd,
                backgroundColor: on
                  ? mixHex(palette.acc, palette.s1, 0.08)
                  : palette.s1,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                opacity: isEdit && !on ? 0.5 : 1,
              }}
            >
              <UiIcon name={PRODUCT_ICON[p]} size={20} color={palette.gold} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <UiText size={14} weight={700} numberOfLines={1}>
                  {INVESTMENT_PRODUCT_LABEL[p]}
                </UiText>
                <UiText size={11} weight={700} color="tx3" numberOfLines={1}>
                  {productNote(p)}
                </UiText>
              </View>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tiệm: ${INVESTMENT_PROVIDER_LABEL[provider]}, đổi tiệm`}
        disabled={isEdit}
        onPress={onOpenShopSheet}
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: 12,
          borderWidth: 1,
          borderColor: palette.bd,
          borderRadius: 14,
          backgroundColor: pressed ? palette.s2 : palette.s1,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          opacity: isEdit ? 0.65 : 1,
        })}
      >
        <UiIcon name="storefront" size={20} color="tx3" />
        <UiText size={14} weight={700} style={{ flex: 1 }}>
          <UiText size={14} weight={700} color="tx3">
            Tiệm{"  "}
          </UiText>
          {INVESTMENT_PROVIDER_LABEL[provider]}
        </UiText>
        {!isEdit ? <UiIcon name="expand_more" size={20} color="tx3" /> : null}
      </Pressable>
    </View>
  );
}

export function InvestmentQtyField({
  mode,
  qtyText,
  availableHeldMilli,
  quickChips,
  tenthOptions,
  submitted,
  showOversell,
  formIssues,
  onQtyChange,
  onStep,
  onSelectChip,
  onSelectTenth,
}: {
  mode: "mua" | "ban";
  qtyText: string;
  availableHeldMilli: number;
  quickChips: readonly QtyChipModel[];
  tenthOptions: readonly TenthChipModel[];
  submitted: boolean;
  showOversell: boolean;
  formIssues: InvestmentFormIssues;
  onQtyChange: (raw: string) => void;
  onStep: (delta: 1 | -1) => void;
  onSelectChip: (qtyMilli: number) => void;
  onSelectTenth: (tenth: number) => void;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const firstRow = tenthOptions.slice(0, 5);
  const secondRow = tenthOptions.slice(5, 10);

  return (
    <View style={{ gap: 8 }}>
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
        {mode === "ban" ? (
          <UiText size={12} weight={700} color="tx3">
            {`Đang giữ ${formatChiQty(availableHeldMilli)} chỉ`}
          </UiText>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bớt 1 chỉ"
          onPress={() => onStep(-1)}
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nhập số chỉ"
          onPress={() => inputRef.current?.focus()}
          style={{
            flex: 1,
            height: 52,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: submitted && formIssues.qty ? palette.err : palette.bd,
            backgroundColor: palette.s1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 12,
            gap: 6,
          }}
        >
          <TextInput
            ref={inputRef}
            accessibilityLabel="Số chỉ"
            value={qtyText}
            onChangeText={onQtyChange}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={palette.tx3}
            selectTextOnFocus
            style={{
              minWidth: 44,
              maxWidth: 120,
              minHeight: 44,
              textAlign: "center",
              fontSize: 24,
              color: palette.tx,
              fontFamily: font.familyFor(700),
            }}
          />
          <UiText size={15} weight={700} color="tx3">
            chỉ
          </UiText>
          <UiIcon name="edit" size={16} color="tx3" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thêm 1 chỉ"
          onPress={() => onStep(1)}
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

      <View
        accessibilityRole="none"
        accessibilityLabel="Số chỉ chẵn"
        style={{ flexDirection: "row", gap: 8 }}
      >
        {quickChips.map((chip) => (
          <Pressable
            key={chip.key}
            accessibilityRole="button"
            accessibilityLabel={`Chọn ${chip.label} chỉ`}
            accessibilityState={{
              selected: chip.selected,
              disabled: chip.disabled,
            }}
            disabled={chip.disabled}
            onPress={() => onSelectChip(chip.qtyMilli)}
            style={{
              flex: 1,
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

      <UiText size={12} weight={700} color="tx3" style={{ marginTop: 2 }}>
        Phần lẻ
      </UiText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Phần lẻ của chỉ"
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
                  item.tenth === 0 ? "Số chỉ chẵn" : `Phần lẻ ${item.label} chỉ`
                }
                accessibilityState={{
                  checked: item.selected,
                  disabled: item.disabled,
                }}
                disabled={item.disabled}
                onPress={() => onSelectTenth(item.tenth)}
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

      <UiText size={11} weight={600} color="tx3">
        − / + đổi 1 chỉ, giữ phần lẻ. Bấm vào số để gõ, vd 1,1 · 2,5 · 0,3.
      </UiText>

      {submitted && formIssues.qty ? (
        <UiText size={12} weight={700} color="err" accessibilityRole="alert">
          {formIssues.qty}
        </UiText>
      ) : null}
      {showOversell && formIssues.oversell ? (
        <UiText size={12} weight={700} color="err" accessibilityRole="alert">
          {formIssues.oversell}
        </UiText>
      ) : null}
    </View>
  );
}
