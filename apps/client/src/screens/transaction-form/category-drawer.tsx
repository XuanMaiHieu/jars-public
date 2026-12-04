import { radius, SCRIM } from "@jars/ui";
import {
  CategoryIcon,
  Input,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { buildDrawerView, type DrawerCategory } from "./category-logic";
import type { TxType } from "./form-logic";

const TILE_GAP = 8;
const COLUMNS = 4;

export interface CategoryDrawerProps {
  /** Mọi danh mục còn sống (cả Chi lẫn Thu). */
  categories: readonly DrawerCategory[];
  /** Số giao dịch của từng danh mục (`useCategoryUsage`), để xếp dùng nhiều nhất trước. */
  usage: ReadonlyMap<string, number> | undefined;
  selectedId: string | null;
  /** Tab mở sẵn (loại giao dịch hiện tại của form). */
  initialTab: TxType;
  onSelect: (category: DrawerCategory) => void;
  onClose: () => void;
  /** Bấm "Thêm danh mục" (tab hiện tại được truyền để màn thêm chọn sẵn loại). */
  onAdd: (type: TxType) => void;
  bottomInset?: number;
}

function TabButton({
  label,
  selected,
  tone,
  onPress,
}: {
  label: string;
  selected: boolean;
  tone: "exp" | "inc";
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flex: 1,
        height: 44,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: selected ? palette.s1 : "transparent",
      }}
    >
      <UiText size={14} weight={700} color={selected ? tone : "tx2"}>
        {label}
      </UiText>
    </Pressable>
  );
}

/**
 * Drawer chọn danh mục (bottom sheet cao 86%, đặt trong khung form — không dùng Modal để
 * lớp mờ và drawer cùng nằm trong form, giống canvas V2Form).
 * Phần cố định: tiêu đề, tab Chi/Thu, ô tìm, gợi ý, link "Thêm danh mục". Phần cuộn: lưới 4 cột.
 * Gắn khi mở (`{open ? <CategoryDrawer/> : null}`) để tab/ô tìm luôn khởi tạo lại.
 */
export function CategoryDrawer({
  categories,
  usage,
  selectedId,
  initialTab,
  onSelect,
  onClose,
  onAdd,
  bottomInset = 0,
}: CategoryDrawerProps) {
  const { palette } = useJarsUi();
  const [tab, setTab] = useState<TxType>(initialTab);
  const [query, setQuery] = useState("");
  const [gridWidth, setGridWidth] = useState(0);
  const view = buildDrawerView(categories, usage, tab, query);
  const tileWidth =
    gridWidth > 0
      ? Math.floor((gridWidth - TILE_GAP * (COLUMNS - 1)) / COLUMNS)
      : 0;

  const switchTab = (next: TxType) => {
    setTab(next);
    setQuery("");
  };

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 30 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
      />
      <View
        role="dialog"
        accessibilityViewIsModal
        aria-label="Chọn danh mục"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: "86%",
          paddingTop: 10,
          paddingHorizontal: 16,
          paddingBottom: 20 + bottomInset,
          borderTopLeftRadius: radius["2xl"],
          borderTopRightRadius: radius["2xl"],
          backgroundColor: palette.s1,
          gap: 12,
          boxShadow: `0 -20px 60px ${SCRIM}`,
          elevation: 16,
        }}
      >
        <View
          style={{
            flexShrink: 0,
            width: 40,
            height: 4,
            borderRadius: 2,
            backgroundColor: palette.s3,
            alignSelf: "center",
          }}
        />
        <View
          style={{
            flexShrink: 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <UiText size={18} weight={700} accessibilityRole="header">
            Chọn danh mục
          </UiText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={onClose}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.md,
              backgroundColor: palette.s2,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiIcon name="close" size={22} color="tx" />
          </Pressable>
        </View>

        <View
          accessibilityRole="tablist"
          accessibilityLabel="Loại giao dịch"
          style={{
            flexShrink: 0,
            flexDirection: "row",
            padding: 4,
            borderRadius: radius.button,
            backgroundColor: palette.s2,
          }}
        >
          <TabButton
            label={`Chi · ${view.expenseCount}`}
            selected={tab === "expense"}
            tone="exp"
            onPress={() => switchTab("expense")}
          />
          <TabButton
            label={`Thu · ${view.incomeCount}`}
            selected={tab === "income"}
            tone="inc"
            onPress={() => switchTab("income")}
          />
        </View>

        <Input
          value={query}
          onChangeText={setQuery}
          placeholder="Tìm danh mục"
          accessibilityLabel="Tìm danh mục"
          autoCorrect={false}
          returnKeyType="search"
          containerStyle={{ flexGrow: 0, flexShrink: 0 }}
        />

        <View style={{ flexShrink: 0, paddingHorizontal: 2 }}>
          <UiText size={12} weight={700} color="tx3" accessibilityRole="text">
            {view.hint}
          </UiText>
        </View>

        <ScrollColumn bottom={{ gap: 4 }}>
          <View
            onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
            style={{ flexDirection: "row", flexWrap: "wrap", gap: TILE_GAP }}
          >
            {tileWidth > 0
              ? view.shown.map((c) => {
                  const selected = c.id === selectedId;
                  return (
                    <Pressable
                      key={c.id}
                      accessibilityRole="button"
                      accessibilityLabel={c.name}
                      accessibilityState={{ selected }}
                      onPress={() => onSelect(c)}
                      style={{
                        width: tileWidth,
                        height: 76,
                        borderRadius: radius.lg,
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        backgroundColor: selected ? palette.s2 : palette.s1,
                        borderWidth: selected ? 2 : 1,
                        borderColor: selected ? palette.acc : palette.bd,
                      }}
                    >
                      <CategoryIcon
                        icon={c.icon}
                        color={c.color}
                        size="xs"
                        style={{ width: 36, height: 36, borderRadius: 12 }}
                      />
                      <View style={{ maxWidth: tileWidth - 8 }}>
                        <UiText
                          size={11}
                          weight={700}
                          color="tx2"
                          numberOfLines={1}
                        >
                          {c.name}
                        </UiText>
                      </View>
                    </Pressable>
                  );
                })
              : null}
          </View>
        </ScrollColumn>

        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Thêm danh mục"
          onPress={() => onAdd(tab)}
          style={{
            flexShrink: 0,
            height: 44,
            borderRadius: radius.md,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: palette.bd,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <UiIcon name="add" size={20} color="tx" />
          <UiText size={14} weight={700}>
            Thêm danh mục
          </UiText>
        </Pressable>
      </View>
    </View>
  );
}
