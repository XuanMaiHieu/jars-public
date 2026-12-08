import type { JarDetail, JarView } from "@jars/core";
import { spacing } from "@jars/ui";
import {
  Button,
  Input,
  Pressable,
  ResponsiveSheet,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { userMessage } from "../../data/errors";
import { useTransferBetweenJars } from "../../data/queries";
import { digitsFromText, groupDigits } from "../transaction-form/panel-logic";
import { shortVnd, tint, vnd } from "./jar-shared";
import {
  computeSweepPreview,
  type SweepSurplusModel,
} from "./sweep-surplus-logic";

/** Sheet xác nhận chuyển tiền dư từ hũ chi tiêu về hũ Tăng trưởng (`PA 5`). */
export function SweepSurplusSheet({
  visible,
  jar,
  savingJar,
  model,
  onClose,
}: {
  visible: boolean;
  jar: JarDetail;
  savingJar: JarView;
  model: SweepSurplusModel;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const transfer = useTransferBetweenJars();

  const [digits, setDigits] = useState(() => String(model.defaultAmount));
  const [note, setNote] = useState(() => model.defaultNote);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setDigits(String(model.defaultAmount));
    setNote(model.defaultNote);
    setError(null);
  }, [visible, model.defaultAmount, model.defaultNote]);

  const amount = Number.parseInt(digits || "0", 10) || 0;
  const preview = computeSweepPreview(jar, savingJar, amount);

  const handleConfirm = () => {
    setError(null);
    if (amount <= 0) {
      setError("Nhập số tiền lớn hơn 0.");
      return;
    }
    if (preview.exceedsBalance) {
      setError("Vượt quá số tiền hiện có trong hũ.");
      return;
    }
    transfer.mutate(
      {
        fromJarId: model.fromJarId,
        toJarId: model.toJarId,
        amount,
        note: note.trim() || model.defaultNote,
      },
      {
        onSuccess: () => {
          showToast({
            message: `Đã chuyển ${vnd(amount)} ₫ về ${savingJar.name}`,
            tone: "success",
          });
          onClose();
        },
        onError: (e) => setError(userMessage(e)),
      },
    );
  };

  return (
    <ResponsiveSheet
      visible={visible}
      size="sm"
      title={`Chuyển dư về ${savingJar.name}`}
      onClose={onClose}
      footer={
        <View
          style={{
            flexDirection: "row",
            gap: 10,
            paddingHorizontal: spacing[4],
            paddingTop: spacing[3],
            paddingBottom: spacing[4],
            borderTopWidth: 1,
            borderTopColor: palette.bd,
            backgroundColor: palette.s1,
          }}
        >
          <Button
            label="Huỷ"
            variant="secondary"
            disabled={transfer.isPending}
            onPress={onClose}
            style={{ flex: 1 }}
          />
          <Button
            label={amount > 0 ? `Chuyển ${shortVnd(amount)}` : "Chuyển"}
            loading={transfer.isPending}
            disabled={amount <= 0 || preview.exceedsBalance}
            onPress={handleConfirm}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <View
        style={{
          paddingHorizontal: spacing[4],
          paddingBottom: spacing[4],
          gap: 14,
        }}
      >
        <UiText size={12} weight={600} color="tx3">
          {`Từ hũ ${jar.name} · có thể hoàn tác trong sổ hũ`}
        </UiText>
        <View
          style={{
            padding: 12,
            borderRadius: 16,
            backgroundColor: palette.s2,
            borderWidth: 1,
            borderColor: palette.bd,
            gap: 8,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <UiText size={13} weight={700} color="tx2">
              {jar.name}
            </UiText>
            <UiText size={13} weight={700}>
              {`${shortVnd(preview.fromBefore)} → ${shortVnd(preview.fromAfter)}`}
            </UiText>
          </View>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <UiIcon name="potted_plant" size={16} color="ok" />
              <UiText size={13} weight={700} color="ok">
                {savingJar.name}
              </UiText>
            </View>
            <UiText size={13} weight={700} color="ok">
              {`${shortVnd(preview.toBefore)} → ${shortVnd(preview.toAfter)}`}
            </UiText>
          </View>
        </View>

        <Input
          label="Số tiền chuyển (₫)"
          value={groupDigits(digits)}
          onChangeText={(text) => {
            setError(null);
            setDigits(digitsFromText(text));
          }}
          keyboardType="numeric"
          placeholder="0"
        />

        {model.chips.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {model.chips.map((chip) => {
              const selected = amount === chip.amount;
              return (
                <Pressable
                  key={chip.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setError(null);
                    setDigits(String(chip.amount));
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: selected
                      ? tint(palette.ok, 0.16)
                      : palette.s2,
                    borderWidth: 1,
                    borderColor: selected ? tint(palette.ok, 0.4) : palette.bd,
                  }}
                >
                  <UiText
                    size={12}
                    weight={700}
                    color={selected ? "ok" : "tx2"}
                  >
                    {chip.label}
                  </UiText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <Input
          label="Ghi chú"
          value={note}
          onChangeText={setNote}
          placeholder={model.defaultNote}
          maxLength={120}
        />

        {model.reserved > 0 ? (
          <UiText
            size={12}
            weight={600}
            color={preview.touchesReserved ? "warn" : "tx3"}
          >
            {preview.touchesReserved
              ? `Số tiền này chạm vào ${vnd(model.reserved)} ₫ đang giữ cho khoản cố định.`
              : `Giữ lại ${vnd(model.reserved)} ₫ cho khoản cố định trong tháng.`}
          </UiText>
        ) : null}

        {error ? (
          <UiText size={12} weight={700} color="warn">
            {error}
          </UiText>
        ) : null}
      </View>
    </ResponsiveSheet>
  );
}
