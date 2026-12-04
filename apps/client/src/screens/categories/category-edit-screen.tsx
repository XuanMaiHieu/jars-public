import type { Category, CategoryType } from "@jars/core";
import { breakpoints, spacing } from "@jars/ui";
import {
  Button,
  EmptyState,
  PageTransition,
  ScrollColumn,
  useJarsUi,
} from "@jars/ui/components";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { useCategories, useCategoryUsage } from "../../data/queries";
import { type ScreenState, screenState } from "../../ui/screen-state";
import { setCategoryFlash } from "./category-flash";
import { CategoryForm } from "./category-form";
import { SkeletonCategoryForm } from "./category-skeletons";

/** Màn thêm / sửa danh mục (mobile). `id` = `new` để thêm; desktop dùng khung bên phải ở danh sách. */
export function CategoryEditScreen() {
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();
  const router = useRouter();
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const { data, error, isPending, isError, isFetching, refetch } =
    useCategories();
  const { data: usage } = useCategoryUsage();
  const isNew = id === "new";
  const category: Category | null = isNew
    ? null
    : (data?.find((c) => c.id === id) ?? null);

  const viewState: ScreenState = isNew
    ? "ready"
    : screenState({
        isPending,
        isError,
        isFetching,
        data,
        isEmpty: (cats) => {
          const found = cats.find((c) => c.id === id);
          return !found || found.deletedAt !== null;
        },
      });

  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/danh-muc");

  // Màn rộng: danh sách đã có khung sửa, không dùng route riêng.
  if (wide) {
    return <Redirect href="/danh-muc" />;
  }

  const defaultType: CategoryType = type === "income" ? "income" : "expense";
  const padLeft = Math.max(insets.left, spacing[4]);
  const padRight = Math.max(insets.right, spacing[4]);

  // Form sẵn sàng: CategoryForm tự giữ header (Quay lại · tiêu đề · Lưu) đứng yên và cuộn phần thân.
  if (viewState === "ready") {
    return (
      <PageTransition
        variant="route-push"
        style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <CategoryForm
          key={category?.id ?? "new"}
          variant="page"
          category={category}
          defaultType={defaultType}
          usageCount={category ? (usage?.get(category.id) ?? 0) : 0}
          onSaved={(_c, created) => {
            setCategoryFlash(created ? "Đã thêm danh mục" : "Đã lưu danh mục");
            close();
          }}
          onDeleted={(c) => {
            setCategoryFlash(`Đã xoá danh mục “${c.name}”`);
            close();
          }}
          onClose={close}
          headerStyle={{
            paddingTop: insets.top + spacing[3],
            paddingLeft: padLeft,
            paddingRight: padRight,
          }}
          bodyStyle={{ paddingLeft: padLeft, paddingRight: padRight }}
        />
      </PageTransition>
    );
  }

  return (
    <PageTransition
      variant="route-push"
      style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollColumn
        style={{ backgroundColor: palette.bg }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + spacing[3],
          paddingLeft: padLeft,
          paddingRight: padRight,
        }}
        automaticallyAdjustKeyboardInsets
      >
        {viewState === "loading" ? (
          <SkeletonCategoryForm />
        ) : viewState === "error" ? (
          <View style={{ flex: 1, justifyContent: "center", gap: spacing[3] }}>
            <EmptyState
              tone="error"
              icon="cloud_off"
              title="Không tải được danh mục"
              description={userMessage(error)}
              actionLabel="Thử lại"
              actionIcon="refresh"
              onAction={() => {
                void refetch();
              }}
            />
            <Button
              label="Quay lại"
              variant="secondary"
              iconName="arrow_back"
              onPress={close}
            />
          </View>
        ) : viewState === "empty" ? (
          <View style={{ flex: 1, justifyContent: "center" }}>
            <EmptyState
              icon="search_off"
              title="Không tìm thấy danh mục"
              description="Danh mục này không tồn tại hoặc đã bị xoá."
              actionLabel="Quay lại"
              actionIcon="arrow_back"
              onAction={close}
            />
          </View>
        ) : null}
      </ScrollColumn>
    </PageTransition>
  );
}
