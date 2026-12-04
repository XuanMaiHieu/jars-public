import type { JarView } from "@jars/core";
import {
  CategoryIcon,
  formatExpression,
  hasOperator,
  Pressable,
  SkeletonBox,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { userMessage } from "../../data/errors";
import type { InteractiveSplitResult } from "./income-split-logic";
import { mixHex, resolveJarVisual, tint, vnd } from "./jar-shared";

/** Nội dung cuộn của sheet: trạng thái tải, cảnh báo và các dòng hũ được chia. */
export function IncomeSplitRows({
  editingJarId,
  error,
  hasError,
  expr,
  loading,
  openJars,
  previewRuleId,
  split,
  onStartEdit,
}: {
  editingJarId: string | null;
  error: unknown;
  hasError: boolean;
  expr: string;
  loading: boolean;
  openJars: readonly JarView[];
  previewRuleId: string | null | undefined;
  split: InteractiveSplitResult | null;
  onStartEdit: (jarId: string, amount: number) => void;
}) {
  const { palette } = useJarsUi();
  if (loading) {
    return (
      <View style={{ gap: 8 }}>
        <SkeletonBox width="100%" height={54} borderRadius={16} tone="s2" />
        <SkeletonBox width="100%" height={54} borderRadius={16} tone="s2" />
      </View>
    );
  }
  if (hasError) {
    return (
      <UiText size={13} color="err">
        {userMessage(error)}
      </UiText>
    );
  }
  if (!split || previewRuleId === null) {
    return (
      <View
        style={{
          padding: 12,
          borderRadius: 14,
          backgroundColor: palette.s2,
          gap: 6,
        }}
      >
        <UiText size={14} weight={700}>
          Chưa có công thức chia cho danh mục này
        </UiText>
        <UiText size={13} color="tx2">
          Khoản thu này đang nằm ở Chưa chia. Bạn có thể tạo công thức trong Cài
          đặt.
        </UiText>
      </View>
    );
  }
  return (
    <>
      {split.notices.hasSkippedJars && split.notices.skippedNote ? (
        <SplitNotice icon="info" message={split.notices.skippedNote} />
      ) : null}
      {split.notices.unallocatedRemainderNote ? (
        <SplitNotice
          icon="inbox"
          message={split.notices.unallocatedRemainderNote}
        />
      ) : null}
      {split.fixedMissingTotal > 0 ? (
        <SplitNotice
          icon="info"
          large
          message={`Thiếu ${vnd(split.fixedMissingTotal)} so với công thức (tổng số chẵn ${vnd(split.fixedWantTotal)}). Có thể sửa tay hoặc để sau.`}
        />
      ) : null}
      <View
        style={{
          borderRadius: 18,
          backgroundColor: palette.s2,
          overflow: "hidden",
        }}
      >
        {split.displayRows.map((row, index) => {
          const isEditing = editingJarId === row.jarId;
          const jar = openJars.find((item) => item.id === row.jarId);
          const visual = jar
            ? resolveJarVisual(jar, palette.acc)
            : { icon: row.icon ?? "savings", color: row.color ?? palette.acc };
          return (
            <Pressable
              key={row.jarId}
              accessibilityRole="button"
              accessibilityLabel={`${row.name}, ${row.tag}, ${vnd(row.amount)} đồng`}
              disabled={!row.editable}
              onPress={() => onStartEdit(row.jarId, row.amount)}
              style={{
                minHeight: 52,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: palette.bd,
                backgroundColor: isEditing
                  ? mixHex(palette.acc, palette.s2, 0.1)
                  : "transparent",
              }}
            >
              <CategoryIcon
                icon={visual.icon}
                color={visual.color}
                size="xs"
                style={{ width: 34, height: 34, borderRadius: 11 }}
              />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <UiText size={15} weight={700} numberOfLines={1}>
                    {row.name}
                  </UiText>
                  <View
                    style={{
                      maxWidth: "100%",
                      paddingHorizontal: 7,
                      paddingVertical: 1,
                      borderRadius: 999,
                      backgroundColor: row.edited
                        ? tint(palette.acc, 0.18)
                        : row.isRemainder
                          ? tint(palette.inc, 0.14)
                          : palette.s3,
                    }}
                  >
                    <UiText
                      size={11}
                      weight={700}
                      color={
                        row.edited ? "acc" : row.isRemainder ? "inc" : "tx2"
                      }
                    >
                      {row.tag}
                    </UiText>
                  </View>
                </View>
                {row.note ? (
                  <UiText
                    size={12}
                    weight={600}
                    color={row.lack > 0 ? "warn" : "tx3"}
                  >
                    {row.note}
                  </UiText>
                ) : null}
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <UiText
                  size={16}
                  weight={700}
                  color={row.isRemainder ? "inc" : row.lack > 0 ? "tx2" : "tx"}
                >
                  {vnd(row.amount)}
                </UiText>
                {isEditing && hasOperator(expr) ? (
                  <UiText size={11} weight={700} color="tx3">
                    {formatExpression(expr)}
                  </UiText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

function SplitNotice({
  message,
  icon,
  large = false,
}: {
  message: string;
  icon: "info" | "inbox";
  large?: boolean;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: large ? 10 : 8,
        padding: 10,
        borderRadius: 14,
        backgroundColor: mixHex(palette.warn, palette.s2, 0.09),
        borderWidth: 1,
        borderColor: tint(palette.warn, 0.35),
      }}
    >
      <UiIcon name={icon} size={large ? 20 : 18} color="warn" />
      <UiText size={13} color="tx2" style={{ flex: 1 }}>
        {message}
      </UiText>
    </View>
  );
}
