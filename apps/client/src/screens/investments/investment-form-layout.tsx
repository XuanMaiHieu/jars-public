import type { InvestmentAsset } from "@jars/core";
import { radius, spacing } from "@jars/ui";
import {
  PageTransition,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { Stack } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";

export function InvestmentFormHeader({
  isEdit,
  mode,
  asset = "gold",
  onClose,
}: {
  isEdit: boolean;
  mode: "mua" | "ban";
  asset?: InvestmentAsset;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const assetWord = asset === "silver" ? "bạc" : "vàng";

  return (
    <View
      style={{
        height: 60,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: spacing[3],
        paddingTop: 8,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng"
        onPress={onClose}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: radius.button,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed ? palette.s2 : "transparent",
        })}
      >
        <UiIcon name="close" size={22} color="tx" />
      </Pressable>
      <UiText
        size={18}
        weight={700}
        accessibilityRole="header"
        style={{ flex: 1 }}
      >
        {isEdit
          ? mode === "ban"
            ? `Sửa giao dịch bán ${assetWord}`
            : `Sửa giao dịch mua ${assetWord}`
          : mode === "ban"
            ? `Ghi bán ${assetWord}`
            : `Ghi mua ${assetWord}`}
      </UiText>
    </View>
  );
}

export function InvestmentFormFooter({
  bottomInset,
  isEdit,
  canDelete,
  ctaLabel,
  busy,
  canSubmit,
  onSave,
  onOpenDelete,
}: {
  bottomInset: number;
  isEdit: boolean;
  canDelete: boolean;
  ctaLabel: string;
  busy: boolean;
  canSubmit: boolean;
  onSave: () => void;
  onOpenDelete: () => void;
}) {
  const { palette } = useJarsUi();

  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        paddingHorizontal: spacing[4],
        paddingTop: 10,
        paddingBottom: Math.max(16, bottomInset),
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        backgroundColor: palette.bg,
      }}
    >
      {isEdit && canDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Xoá giao dịch"
          onPress={onOpenDelete}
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
          <UiIcon name="delete" size={22} color="err" />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ctaLabel}
        accessibilityState={{ disabled: !canSubmit }}
        disabled={!canSubmit}
        onPress={onSave}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 52,
          borderRadius: 14,
          backgroundColor: canSubmit ? palette.acc : palette.s3,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed && canSubmit ? 0.88 : 1,
        })}
      >
        <UiText size={16} weight={700} color={canSubmit ? "accTx" : "tx3"}>
          {busy ? "Đang lưu…" : ctaLabel}
        </UiText>
      </Pressable>
    </View>
  );
}

export function InvestmentFormShell({ children }: { children: ReactNode }) {
  const { palette } = useJarsUi();

  return (
    <PageTransition
      variant="route-modal"
      style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      {children}
    </PageTransition>
  );
}
