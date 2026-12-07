import type { JarDetail } from "@jars/core";
import { radius, spacing } from "@jars/ui";
import {
  Button,
  Dialog,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { userMessage } from "../../data/errors";
import { useDeleteJar, useUpdateJar } from "../../data/queries";
import { buildClosedGoalDetailModel } from "./closed-goals-section-logic";
import { heroJarAmountSize, resolveJarVisual, vnd } from "./jar-shared";

interface ClosedGoalDetailCardProps {
  d: JarDetail;
  parentName: string | null;
  onDeleted: () => void;
}

/** Thẻ tóm tắt mục tiêu đã đóng: tổng đã chi, hoàn về, mở lại hoặc xoá mềm (`V2MucTieuDaDong`). */
export function ClosedGoalDetailCard({
  d,
  parentName,
  onDeleted,
}: ClosedGoalDetailCardProps) {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const updateJar = useUpdateJar();
  const deleteJar = useDeleteJar();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const model = buildClosedGoalDetailModel(d, parentName);
  const visual = resolveJarVisual(d, palette.acc);
  const spentText = vnd(model.spent);
  const spentSize = heroJarAmountSize(spentText, 32);
  const busy = updateJar.isPending || deleteJar.isPending;

  const handleReopen = () => {
    updateJar.mutate(
      { id: d.id, patch: { status: "active" } },
      {
        onSuccess: () =>
          showToast({
            message: `Đã mở lại mục tiêu “${d.name}”`,
            tone: "success",
          }),
        onError: (e) => showToast({ message: userMessage(e), tone: "error" }),
      },
    );
  };

  const handleDelete = () => {
    deleteJar.mutate(
      { id: d.id },
      {
        onSuccess: () => {
          setDeleteOpen(false);
          showToast({
            message: `Đã xoá mục tiêu “${d.name}”`,
            tone: "success",
          });
          onDeleted();
        },
        onError: (e) => {
          setDeleteOpen(false);
          showToast({ message: userMessage(e), tone: "error" });
        },
      },
    );
  };

  return (
    <>
      <View
        style={{
          padding: spacing[4],
          borderRadius: 22,
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
          gap: spacing[3],
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing[2],
          }}
        >
          <UiText size={13} weight={700} color="tx2">
            Đã chi cho mục tiêu
          </UiText>
          <View
            style={{
              paddingHorizontal: spacing[2],
              paddingVertical: 3,
              borderRadius: radius.full,
              backgroundColor: palette.s3,
            }}
          >
            <UiText size={11} weight={700} color="tx2">
              Đã đóng
            </UiText>
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "baseline",
            gap: 4,
          }}
        >
          <UiText
            size={spentSize}
            lineHeight={Math.round(spentSize * 1.2)}
            weight={700}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {spentText}
          </UiText>
          <UiText size={16} weight={700} color="tx3">
            ₫
          </UiText>
        </View>

        {model.target > 0 ? (
          <View style={{ gap: 6 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: spacing[2],
              }}
            >
              <UiText size={12} weight={600} color="tx3">
                {`Mục tiêu: ${vnd(model.target)}`}
              </UiText>
              <UiText size={12} weight={700} color="tx2">
                {`${model.pct}%`}
              </UiText>
            </View>
            <View
              style={{
                height: 6,
                borderRadius: 999,
                backgroundColor: palette.s3,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: 6,
                  width: `${model.pct}%`,
                  borderRadius: 999,
                  backgroundColor: visual.color,
                  opacity: 0.72,
                }}
              />
            </View>
          </View>
        ) : null}

        <UiText size={12} weight={600} color="tx3">
          {model.summaryLine}
        </UiText>

        <View style={{ flexDirection: "row", gap: spacing[2] }}>
          <Button
            label="Mở lại mục tiêu"
            iconName="replay"
            variant="secondary"
            loading={updateJar.isPending}
            disabled={busy}
            onPress={handleReopen}
            style={{ flex: 1 }}
          />
          <Button
            label="Xoá"
            iconName="delete_outline"
            variant="secondary"
            disabled={busy}
            onPress={() => setDeleteOpen(true)}
          />
        </View>
      </View>

      <Dialog
        visible={deleteOpen}
        variant="danger"
        title={`Xoá mục tiêu “${d.name}”?`}
        description={`Các khoản chi đã gắn vào mục tiêu này sẽ rơi về hũ mặc định của danh mục (${model.parentLabel}).`}
        confirmLabel="Xoá mục tiêu"
        loading={deleteJar.isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </>
  );
}
