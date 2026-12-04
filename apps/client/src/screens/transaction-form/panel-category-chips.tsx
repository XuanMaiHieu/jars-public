import {
  Button,
  CategoryIcon,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import type { ScreenState } from "../../ui/screen-state";
import { mixHex } from "./color-logic";
import type { TxType } from "./form-logic";
import { CategoryChipsSkeleton } from "./transaction-skeletons";

export interface PanelChip {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface PanelCategoryChipsProps {
  type: TxType;
  selectedId: string | null;
  categoryError?: string | undefined;
  chips: readonly PanelChip[];
  categoriesState: ScreenState;
  categoriesError: string | null;
  onSelect: (categoryId: string) => void;
  onOpenAll: () => void;
  onRetry: () => void;
  onGoToCategories: () => void;
}

/** Khối chọn danh mục (lưới chip 2 cột + trạng thái tải/lỗi/rỗng) trong panel Desktop. */
export function PanelCategoryChips(p: PanelCategoryChipsProps) {
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <UiText size={13} weight={600} color={p.categoryError ? "err" : "tx2"}>
          {p.categoryError ?? "Danh mục"}
        </UiText>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Tất cả danh mục"
          onPress={p.onOpenAll}
          hitSlop={8}
        >
          <UiText size={13} weight={700} color="acc">
            Tất cả
          </UiText>
        </Pressable>
      </View>
      {p.categoriesState === "loading" ? (
        <CategoryChipsSkeleton />
      ) : p.categoriesState === "error" ? (
        <CategoryErrorBox error={p.categoriesError} onRetry={p.onRetry} />
      ) : p.categoriesState === "empty" ? (
        <CategoryEmptyBox type={p.type} onGoToCategories={p.onGoToCategories} />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {p.chips.map((c) => (
            <CategoryChipItem
              key={c.id}
              chip={c}
              selected={c.id === p.selectedId}
              onSelect={() => p.onSelect(c.id)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function CategoryChipItem({
  chip,
  selected,
  onSelect,
}: {
  chip: PanelChip;
  selected: boolean;
  onSelect: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={chip.name}
      accessibilityState={{ selected, checked: selected }}
      onPress={onSelect}
      style={({ pressed, hovered }) => ({
        flexBasis: "47%",
        flexGrow: 1,
        maxWidth: "48.8%",
        height: 40,
        paddingLeft: 7,
        paddingRight: 10,
        borderRadius: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: selected
          ? mixHex(palette.acc, palette.s2, 0.14)
          : pressed || hovered
            ? palette.s3
            : palette.s2,
        borderWidth: 1.5,
        borderColor: selected
          ? palette.acc
          : hovered
            ? palette.tx3
            : palette.bd,
      })}
    >
      <CategoryIcon
        icon={chip.icon}
        color={chip.color}
        size="xs"
        glyphSize={16}
        style={{ width: 26, height: 26, borderRadius: 8 }}
      />
      <UiText size={13} weight={700} numberOfLines={1} style={{ flex: 1 }}>
        {chip.name}
      </UiText>
      {selected ? <UiIcon name="check" size={15} color="acc" /> : null}
    </Pressable>
  );
}

function CategoryErrorBox({
  error,
  onRetry,
}: {
  error: string | null;
  onRetry: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="alert"
      style={{
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: palette.bd,
        backgroundColor: palette.s2,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <UiIcon name="error" size={18} color="err" />
        <UiText size={13} color="err" style={{ flex: 1 }}>
          {error ?? "Không tải được danh mục."}
        </UiText>
      </View>
      <Button
        label="Thử lại"
        variant="secondary"
        iconName="refresh"
        onPress={onRetry}
      />
    </View>
  );
}

function CategoryEmptyBox({
  type,
  onGoToCategories,
}: {
  type: TxType;
  onGoToCategories: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: palette.bd,
        backgroundColor: palette.s2,
        gap: 8,
      }}
    >
      <UiText size={13} color="tx2">
        {`Chưa có danh mục ${type === "income" ? "thu" : "chi"}.`}
      </UiText>
      <Button
        label="Thêm danh mục"
        variant="secondary"
        iconName="add"
        onPress={onGoToCategories}
      />
    </View>
  );
}
