import {
  INVESTMENT_PRODUCT_LABEL,
  INVESTMENT_PROVIDER_LABEL,
} from "@jars/core";
import { breakpoints, spacing } from "@jars/ui";
import {
  Dialog,
  EmptyState,
  PageTransition,
  ScrollColumn,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import {
  useAssetPrices,
  useDeleteInvestment,
  useInvestment,
  useRestoreInvestment,
} from "../../data/investment-queries";
import { DesktopShell } from "../../navigation/desktop-shell";
import { screenState } from "../../ui/screen-state";
import { IconButton } from "../jars/jar-parts";
import {
  InvestmentDetailActionBar,
  InvestmentDetailHistorySection,
  InvestmentDetailSummaryCard,
} from "./investment-detail-parts";
import { PositionBuyPriceChart } from "./investments-charts";
import { InvestmentDetailSkeleton } from "./investments-parts";

/** Màn chi tiết vị thế vàng (`V2DauTuChiTiet`). */
export function InvestmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  const [deleteOpen, setDeleteOpen] = useState(false);
  const detailQuery = useInvestment(id ?? "", { enabled: Boolean(id) });
  const d = detailQuery.data;

  const pricesQuery = useAssetPrices(
    d ? { provider: d.provider, product: d.product } : undefined,
  );
  const deletePos = useDeleteInvestment();
  const restorePos = useRestoreInvestment();

  const state = screenState({
    isPending: detailQuery.isPending,
    isError: detailQuery.isError,
    isFetching: detailQuery.isFetching,
    data: d,
  });

  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/dau-tu");

  const handleDeletePosition = async () => {
    if (!d) return;
    const posId = d.id;
    try {
      await deletePos.mutateAsync(posId);
      setDeleteOpen(false);
      close();
      showToast({
        message: `Đã xoá vị thế ${INVESTMENT_PRODUCT_LABEL[d.product]}`,
        actionLabel: "Hoàn tác",
        onAction: () => {
          void restorePos.mutateAsync(posId).catch((e: unknown) => {
            showToast({ message: userMessage(e), tone: "error" });
          });
        },
      });
    } catch (e) {
      setDeleteOpen(false);
      showToast({ message: userMessage(e), tone: "error" });
    }
  };

  const padX = Math.max(insets.left, wide ? spacing[6] : spacing[4]);
  const productLabel = d ? INVESTMENT_PRODUCT_LABEL[d.product] : "Vị thế";
  const providerLabel = d ? INVESTMENT_PROVIDER_LABEL[d.provider] : "";

  const content = (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: palette.bg,
        ...(wide
          ? { maxWidth: 760, width: "100%", alignSelf: "center" }
          : null),
      }}
    >
      <View
        style={{
          paddingTop: insets.top + spacing[3],
          paddingHorizontal: padX,
          paddingBottom: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <IconButton icon="arrow_back" label="Quay lại Đầu tư" onPress={close} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText
            size={18}
            weight={700}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {productLabel}
          </UiText>
          {providerLabel ? (
            <UiText size={12} weight={700} color="tx3" numberOfLines={1}>
              {`${providerLabel} · ${d?.asset === "silver" ? "bạc" : "vàng"}`}
            </UiText>
          ) : null}
        </View>
        {d ? (
          <IconButton
            icon="delete"
            label="Xoá vị thế"
            color="err"
            onPress={() => setDeleteOpen(true)}
          />
        ) : null}
      </View>

      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: padX,
          paddingTop: 8,
          paddingBottom: spacing[4],
          gap: 12,
        }}
      >
        {state === "error" ? (
          <EmptyState
            tone="error"
            icon="cloud_off"
            title="Không tải được vị thế"
            description={userMessage(detailQuery.error)}
            actionLabel="Thử lại"
            actionIcon="refresh"
            onAction={() => void detailQuery.refetch()}
          />
        ) : d ? (
          <>
            <InvestmentDetailSummaryCard detail={d} />

            <PositionBuyPriceChart
              prices={pricesQuery.data ?? []}
              entries={d.entries}
              avgCostPerChi={
                d.asset === "silver" ? d.avgCostPerUnit : d.avgCostPerChi
              }
              asset={d.asset}
            />

            <InvestmentDetailHistorySection
              detail={d}
              onEditEntry={(mode, entryId) =>
                router.push({
                  pathname: "/dau-tu/ghi",
                  params: { mode, investmentId: d.id, entryId },
                })
              }
            />
          </>
        ) : (
          <InvestmentDetailSkeleton />
        )}
      </ScrollColumn>

      {d ? (
        <InvestmentDetailActionBar
          padX={padX}
          bottomInset={insets.bottom}
          canSell={d.heldMilli > 0}
          onBuyMore={() =>
            router.push({
              pathname: "/dau-tu/ghi",
              params: { mode: "mua", investmentId: d.id },
            })
          }
          onSell={() =>
            router.push({
              pathname: "/dau-tu/ghi",
              params: { mode: "ban", investmentId: d.id },
            })
          }
        />
      ) : null}

      <Dialog
        visible={deleteOpen}
        variant="danger"
        title={`Xoá vị thế ${productLabel}?`}
        description="Xoá cả lịch sử mua/bán của vị thế này. Số dư tiền mặt được tính lại. Có thể hoàn tác ngay sau khi xoá."
        cancelLabel="Huỷ"
        confirmLabel="Xoá"
        loading={deletePos.isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDeletePosition()}
      />
    </View>
  );

  if (wide) {
    return (
      <DesktopShell>
        <Stack.Screen options={{ headerShown: false }} />
        <PageTransition
          variant="route-push"
          wide
          style={{ flex: 1, minHeight: 0 }}
        >
          {content}
        </PageTransition>
      </DesktopShell>
    );
  }

  return (
    <PageTransition
      variant="route-push"
      style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      {content}
    </PageTransition>
  );
}
