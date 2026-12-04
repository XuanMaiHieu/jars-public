import { type Category, type CategoryType, formatVnd } from "@jars/core";
import { breakpoints, radius, spacing, typeScale } from "@jars/ui";
import {
  Button,
  CategoryIcon,
  EmptyState,
  PageTransition,
  Pressable,
  ScrollColumn,
  SegmentedControl,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Platform, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { useCategories, useCategoryUsage } from "../../data/queries";
import { useFont } from "../../fonts/font-provider";
import { screenState } from "../../ui/screen-state";
import { takeCategoryFlash } from "./category-flash";
import { CategoryForm } from "./category-form";
import {
  type CategoryMonthStat,
  countByType,
  TYPE_LABEL,
  visibleOfType,
} from "./category-logic";
import { SkeletonCategoryList } from "./category-skeletons";
import { useCategoryMonthStats } from "./use-category-month-stats";

type Selection = string | "new" | null;

function monthLabel(month: string): string {
  const [y, m] = month.split("-");
  return `${Number(m)}/${y}`;
}

function CategoryRow({
  category,
  selected,
  first,
  onPress,
  wide,
  stat,
  usage,
}: {
  category: Category;
  selected: boolean;
  first: boolean;
  onPress: () => void;
  wide: boolean;
  stat: CategoryMonthStat | undefined;
  /** Số giao dịch còn sống, mọi thời gian (undefined = đang tải). */
  usage: number | undefined;
}) {
  const { palette } = useJarsUi();
  const total =
    stat && stat.total > 0
      ? category.type === "expense"
        ? formatVnd(-stat.total, { symbol: false })
        : formatVnd(stat.total, { sign: "always", symbol: false })
      : "—";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${category.name}, sửa danh mục`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: wide ? 14 : spacing[3],
        paddingVertical: wide ? 10 : 11,
        paddingHorizontal: wide ? spacing[4] : spacing[3],
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.bd,
        backgroundColor: selected
          ? palette.s2
          : pressed
            ? palette.s2
            : "transparent",
      })}
    >
      <CategoryIcon
        icon={category.icon}
        color={category.color}
        size={wide ? "sm" : "sm"}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText
          numberOfLines={1}
          size={typeScale.bodyLg.size - 1}
          lineHeight={22}
          weight={700}
        >
          {category.name}
        </UiText>
        {wide || usage === undefined ? null : (
          <UiText
            numberOfLines={1}
            size={typeScale.small.size}
            color="tx3"
          >{`${usage} giao dịch`}</UiText>
        )}
      </View>
      {wide ? (
        <>
          <UiText
            size={typeScale.body.size}
            color="tx2"
            align="right"
            style={{ width: 90 }}
          >
            {usage === undefined ? "—" : String(usage)}
          </UiText>
          <UiText
            size={typeScale.body.size}
            weight={700}
            color={
              stat && stat.total > 0
                ? category.type === "expense"
                  ? "exp"
                  : "inc"
                : "tx3"
            }
            align="right"
            style={{ width: 120 }}
          >
            {total}
          </UiText>
        </>
      ) : null}
      <UiIcon name="chevron_right" size={20} color="tx3" />
    </Pressable>
  );
}

function SearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  return (
    <View
      style={{
        flex: 1,
        minWidth: 200,
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[2],
        paddingHorizontal: spacing[3],
        borderRadius: radius.button,
        borderWidth: 1,
        borderColor: palette.bd,
        backgroundColor: palette.s1,
      }}
    >
      <UiIcon name="search" size={20} color="tx3" />
      <TextInput
        accessibilityLabel="Tìm danh mục"
        placeholder="Tìm danh mục"
        placeholderTextColor={palette.tx3}
        value={value}
        onChangeText={onChange}
        style={{
          flex: 1,
          minWidth: 0,
          color: palette.tx,
          fontSize: 16,
          fontFamily: font.familyFor(400),
        }}
      />
    </View>
  );
}

function CategoriesBody() {
  const router = useRouter();
  const { showToast } = useToast();
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const { data, error, isPending, isError, isFetching, refetch } =
    useCategories();
  const { month, stats } = useCategoryMonthStats();
  const { data: usageMap } = useCategoryUsage();
  const [type, setType] = useState<CategoryType>("expense");
  const [selected, setSelected] = useState<Selection>(null);
  const [query, setQuery] = useState("");

  // Toast chờ từ màn sửa (mobile) sau khi quay lại danh sách.
  useFocusEffect(
    useCallback(() => {
      const flash = takeCategoryFlash();
      if (flash) showToast({ message: flash, tone: "success" });
    }, [showToast]),
  );

  const all = data ?? [];
  const counts = countByType(all);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = visibleOfType(data ?? [], type);
    return q ? items.filter((c) => c.name.toLowerCase().includes(q)) : items;
  }, [data, type, query]);

  const pad = wide ? spacing[8] : spacing[4];
  const typeOptions = [
    { value: "expense" as const, label: `Chi · ${counts.expense}` },
    { value: "income" as const, label: `Thu · ${counts.income}` },
  ];

  const addNew = () => {
    if (wide) setSelected("new");
    else
      router.push({ pathname: "/danh-muc/[id]", params: { id: "new", type } });
  };
  const open = (c: Category) => {
    if (wide) setSelected(c.id);
    else router.push({ pathname: "/danh-muc/[id]", params: { id: c.id } });
  };

  // Desktop: khung phải luôn có một danh mục đang chọn (mặc định dòng đầu).
  const panelCategory =
    selected === "new"
      ? null
      : (all.find((c) => c.id === selected && c.deletedAt === null) ??
        list[0] ??
        null);
  const showPanel = wide && (selected === "new" || panelCategory !== null);

  const listState = screenState({
    isPending,
    isError,
    isFetching,
    data,
    isEmpty: () => list.length === 0,
  });

  const listCard =
    listState === "loading" ? (
      <SkeletonCategoryList wide={wide} />
    ) : listState === "error" ? (
      <EmptyState
        tone="error"
        icon="cloud_off"
        title="Không tải được danh mục"
        description={userMessage(error)}
        actionLabel="Thử lại"
        actionIcon="refresh"
        onAction={() => void refetch()}
      />
    ) : listState === "empty" ? (
      <EmptyState
        icon={query.trim() ? "search_off" : "category"}
        title={
          query.trim()
            ? "Không tìm thấy danh mục"
            : `Chưa có danh mục ${TYPE_LABEL[type].toLowerCase()}`
        }
        description={
          query.trim()
            ? "Thử từ khoá khác hoặc xoá tìm kiếm."
            : `Thêm danh mục ${TYPE_LABEL[type].toLowerCase()} đầu tiên để phân loại giao dịch.`
        }
        actionLabel={query.trim() ? "Xoá tìm kiếm" : "Thêm danh mục"}
        actionIcon={query.trim() ? "close" : "add"}
        onAction={query.trim() ? () => setQuery("") : addNew}
      />
    ) : (
      <View
        style={{
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
          borderRadius: radius["2xl"] - 6,
          overflow: "hidden",
        }}
      >
        {wide ? (
          <View
            style={{
              flexDirection: "row",
              gap: 14,
              paddingHorizontal: spacing[4],
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderBottomColor: palette.bd,
            }}
          >
            <UiText
              size={typeScale.small.size}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.7}
              style={{ flex: 1 }}
            >
              Danh mục
            </UiText>
            <UiText
              size={typeScale.small.size}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.7}
              align="right"
              style={{ width: 90 }}
            >
              Giao dịch
            </UiText>
            <UiText
              size={typeScale.small.size}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.7}
              align="right"
              style={{ width: 120 }}
            >
              Tháng này
            </UiText>
            <View style={{ width: 20 }} />
          </View>
        ) : null}
        {list.map((c, i) => (
          <CategoryRow
            key={c.id}
            category={c}
            first={i === 0 && !wide}
            wide={wide}
            selected={wide && panelCategory?.id === c.id && selected !== "new"}
            stat={stats.get(c.id)}
            usage={usageMap ? (usageMap.get(c.id) ?? 0) : undefined}
            onPress={() => open(c)}
          />
        ))}
      </View>
    );

  const handleSaved = (c: Category, created: boolean) => {
    showToast({
      message: created ? "Đã thêm danh mục" : "Đã lưu danh mục",
      tone: "success",
    });
    setType(c.type);
    setSelected(c.id);
  };
  const handleDeleted = (c: Category) => {
    showToast({ message: `Đã xoá danh mục “${c.name}”`, tone: "success" });
    setSelected(null);
  };

  const header = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing[3],
      }}
    >
      {!wide ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại Cài đặt"
          onPress={() =>
            router.canGoBack() ? router.back() : router.navigate("/cai-dat")
          }
          style={({ pressed, hovered }) => ({
            width: 44,
            height: 44,
            borderRadius: radius.button,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
          })}
        >
          <UiIcon name="arrow_back" size={22} color="tx" />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <UiText
          accessibilityRole="header"
          size={wide ? 26 : 24}
          lineHeight={wide ? 32 : 30}
          weight={700}
        >
          Danh mục
        </UiText>
        {wide ? (
          <UiText size={typeScale.body.size} color="tx3">
            {`${counts.expense + counts.income} danh mục · số liệu cột phải là tháng ${monthLabel(month)}`}
          </UiText>
        ) : null}
      </View>
      <Button
        label={wide ? "Thêm danh mục" : "Thêm"}
        iconName="add"
        onPress={addNew}
        style={{ minHeight: 44, paddingHorizontal: spacing[4] }}
      />
    </View>
  );

  const typeSwitch = (
    <SegmentedControl<CategoryType>
      accessibilityLabel="Loại danh mục"
      value={type}
      onChange={(t) => {
        setType(t);
        setSelected(null);
      }}
      options={typeOptions}
      style={wide ? { width: 240 } : undefined}
    />
  );

  const padLeft = Math.max(insets.left, pad);
  const padRight = Math.max(insets.right, pad);
  const panelPad = spacing[5];

  /* ---------------- Desktop: header trang đứng yên, danh sách và panel cuộn riêng ---------------- */
  if (wide) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: palette.bg,
          gap: spacing[4],
          paddingTop: insets.top + spacing[8],
          paddingLeft: padLeft,
          paddingRight: padRight,
        }}
      >
        {header}
        <View
          style={{
            flex: 1,
            minHeight: 0,
            flexDirection: "row",
            gap: spacing[6],
          }}
        >
          <View style={{ flex: 3, minWidth: 0, minHeight: 0, gap: spacing[3] }}>
            <View style={{ flexDirection: "row", gap: spacing[3] }}>
              {typeSwitch}
              <SearchBox value={query} onChange={setQuery} />
            </View>
            <ScrollColumn>
              <PageTransition
                variant="content"
                transitionKey={`${type}:${listState === "loading" ? "loading" : "ready"}`}
              >
                {listCard}
              </PageTransition>
            </ScrollColumn>
          </View>
          {showPanel ? (
            // Cột panel: khung co theo nội dung, chạm đáy cột thì cuộn bên trong.
            <View
              style={{
                flex: 2,
                minWidth: 320,
                minHeight: 0,
                paddingBottom: spacing[6],
              }}
            >
              <PageTransition
                variant="panel"
                transitionKey={
                  selected === "new"
                    ? `new-${type}`
                    : (panelCategory?.id ?? "none")
                }
                wide
                style={{ flexShrink: 1, minHeight: 0 }}
              >
                <View
                  style={{
                    flexShrink: 1,
                    minHeight: 0,
                    borderRadius: radius.xl,
                    backgroundColor: palette.s1,
                    borderWidth: 1,
                    borderColor: palette.bd,
                    overflow: "hidden",
                  }}
                >
                  <CategoryForm
                    key={
                      selected === "new"
                        ? `new-${type}`
                        : (panelCategory?.id ?? "none")
                    }
                    variant="panel"
                    category={selected === "new" ? null : panelCategory}
                    defaultType={type}
                    usageCount={
                      panelCategory ? (usageMap?.get(panelCategory.id) ?? 0) : 0
                    }
                    onSaved={handleSaved}
                    onDeleted={handleDeleted}
                    onClose={() => setSelected(null)}
                    headerStyle={{
                      paddingTop: panelPad,
                      paddingHorizontal: panelPad,
                    }}
                    bodyStyle={{ paddingHorizontal: panelPad }}
                  />
                </View>
              </PageTransition>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  /* ---------------- Mobile: tiêu đề + nút Thêm + tab Chi/Thu đứng yên ---------------- */
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View
        style={{
          gap: spacing[4],
          paddingTop: insets.top + spacing[3],
          paddingBottom: spacing[4],
          paddingLeft: padLeft,
          paddingRight: padRight,
        }}
      >
        {header}
        {typeSwitch}
      </View>
      <ScrollColumn
        contentContainerStyle={{ paddingLeft: padLeft, paddingRight: padRight }}
      >
        <PageTransition
          variant="content"
          transitionKey={`${type}:${listState === "loading" ? "loading" : "ready"}`}
        >
          {listCard}
        </PageTransition>
      </ScrollColumn>
    </View>
  );
}

/** Tab Danh mục (FR-10): danh sách Chi / Thu; mobile mở màn sửa riêng, desktop sửa ở khung bên phải. */
export function CategoriesScreen() {
  return <CategoriesBody />;
}
