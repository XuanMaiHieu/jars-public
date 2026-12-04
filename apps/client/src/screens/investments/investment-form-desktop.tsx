import { INVESTMENT_PROVIDER_LABEL } from "@jars/core";
import { spacing } from "@jars/ui";
import {
  PageTransition,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { Stack } from "expo-router";
import { type ComponentRef, useEffect, useRef } from "react";
import { Platform, type TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DesktopShell } from "../../navigation/desktop-shell";
import { InvestmentFormDesktopMoney } from "./investment-form-desktop-money";
import { InvestmentFormDesktopQty } from "./investment-form-desktop-qty";
import { InvestmentFormDesktopShops } from "./investment-form-desktop-shops";
import { InvestmentFormDesktopSummary } from "./investment-form-desktop-summary";
import { shouldAutofocusDesktopQty } from "./investment-form-logic";
import { InvestmentAssetSwitch } from "./investment-silver-fields";
import { SHORT_PRODUCT_LABEL } from "./investments-logic";
import { useDesktopFormKeys } from "./use-desktop-form-keys";
import type { InvestmentFormController } from "./use-investment-form";

/** Form Ghi / Sửa vàng trên desktop (`V2DesktopDauTuGhi`). */
export function InvestmentFormDesktop({ f }: { f: InvestmentFormController }) {
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const qtyInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const noteFocusedRef = useDesktopFormKeys(f);
  const goldAlreadyFocusedRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    if (
      !shouldAutofocusDesktopQty({
        asset: f.asset,
        product: f.product,
        goldAlreadyFocused: goldAlreadyFocusedRef.current,
      })
    ) {
      return;
    }
    if (f.asset === "gold") goldAlreadyFocusedRef.current = true;
    const id = setTimeout(() => qtyInputRef.current?.focus(), 40);
    return () => clearTimeout(id);
  }, [f.asset, f.product]);

  const assetWord = f.asset === "silver" ? "bạc" : "vàng";
  const crumb = f.isEdit
    ? `${SHORT_PRODUCT_LABEL[f.product]} · ${INVESTMENT_PROVIDER_LABEL[f.provider]} / Sửa`
    : f.mode === "ban"
      ? "Bán"
      : "Mua";
  const title = f.isEdit
    ? f.mode === "ban"
      ? `Sửa giao dịch bán ${assetWord}`
      : `Sửa giao dịch mua ${assetWord}`
    : f.mode === "ban"
      ? `Ghi bán ${assetWord}`
      : `Ghi mua ${assetWord}`;

  return (
    <DesktopShell>
      <Stack.Screen options={{ headerShown: false }} />
      <PageTransition
        variant="route-modal"
        wide
        style={{ flex: 1, minHeight: 0 }}
      >
        <View
          ref={f.rootRef}
          collapsable={false}
          onLayout={(event) => f.setRootHeight(event.nativeEvent.layout.height)}
          style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
        >
          <View
            style={{
              paddingTop: insets.top + spacing[6],
              paddingBottom: spacing[4],
              paddingHorizontal: spacing[6],
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quay lại Đầu tư"
              onPress={f.close}
              style={({ pressed, hovered }) => ({
                width: 44,
                height: 44,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: palette.bd,
                backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <UiIcon name="arrow_back" size={22} color="tx" />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <UiText
                size={13}
                weight={700}
                color="tx3"
                numberOfLines={1}
              >{`Đầu tư / ${crumb}`}</UiText>
              <UiText
                size={26}
                lineHeight={32}
                weight={700}
                accessibilityRole="header"
                numberOfLines={1}
              >
                {title}
              </UiText>
            </View>
            {!f.isEdit ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View
                  accessibilityRole="tablist"
                  accessibilityLabel="Mua hoặc bán"
                  style={{
                    flexDirection: "row",
                    width: 248,
                    padding: 4,
                    borderRadius: 14,
                    backgroundColor: palette.s1,
                    borderWidth: 1,
                    borderColor: palette.bd,
                  }}
                >
                  {(["mua", "ban"] as const).map((mode) => {
                    const on = f.mode === mode;
                    return (
                      <Pressable
                        key={mode}
                        accessibilityRole="tab"
                        accessibilityLabel={mode === "mua" ? "Mua" : "Bán"}
                        accessibilityState={{ selected: on }}
                        onPress={() => f.handleModeSelect(mode)}
                        style={{
                          flex: 1,
                          minHeight: 44,
                          borderRadius: 10,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: on ? palette.s3 : "transparent",
                        }}
                      >
                        <UiText
                          size={15}
                          weight={700}
                          color={on ? "tx" : "tx3"}
                        >
                          {mode === "mua" ? "Mua" : "Bán"}
                        </UiText>
                      </Pressable>
                    );
                  })}
                </View>
                <InvestmentAssetSwitch
                  asset={f.asset}
                  onSelect={f.handleAssetSelect}
                />
              </View>
            ) : null}
          </View>
          <ScrollColumn
            contentContainerStyle={{
              paddingHorizontal: spacing[6],
              paddingBottom: spacing[6],
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 20,
                minWidth: 0,
              }}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 16 }}>
                <InvestmentFormDesktopShops f={f} />
                <InvestmentFormDesktopQty f={f} inputRef={qtyInputRef} />
                <InvestmentFormDesktopMoney
                  f={f}
                  noteFocusedRef={noteFocusedRef}
                />
              </View>
              <InvestmentFormDesktopSummary f={f} />
            </View>
          </ScrollColumn>
        </View>
      </PageTransition>
    </DesktopShell>
  );
}
