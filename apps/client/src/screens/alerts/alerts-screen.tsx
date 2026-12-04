import { breakpoints, spacing } from "@jars/ui";
import {
  BudgetBar,
  CategoryIcon,
  EmptyState,
  PageTransition,
  Pressable,
  ScrollColumn,
  SkeletonBox,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { DesktopShell } from "../../navigation/desktop-shell";
import { IconButton, useToneColor } from "../jars/jar-parts";
import { heroJarAmountSize, tint } from "../jars/jar-shared";
import {
  type AlertItem,
  type AlertTarget,
  alertsSubtitle,
  pickTop,
} from "./alerts-logic";
import { useAlerts } from "./use-alerts";

/** Thẻ lớn cho mục quan trọng nhất (PA B, PRD-04 bổ sung 18/11). */
function TopCard({
  item,
  onGo,
  onSnooze,
}: {
  item: AlertItem;
  onGo: (t: AlertTarget) => void;
  onSnooze: () => void;
}) {
  const { palette } = useJarsUi();
  const tone = useToneColor();
  const accent = tone(item.tone);
  return (
    <View
      accessibilityLabel="Quan trọng nhất"
      accessibilityLiveRegion="polite"
      style={{
        padding: 18,
        borderRadius: 24,
        backgroundColor: palette.s1,
        borderWidth: 1.5,
        borderColor: accent,
        gap: 12,
      }}
    >
      <View
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: 24,
          backgroundColor: tint(accent, 0.1),
        }}
        pointerEvents="none"
      />
      <View
        style={{
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 999,
          backgroundColor: accent,
        }}
      >
        <UiIcon name={item.tagIcon} size={16} color={palette.bg} />
        <UiText
          size={12}
          weight={700}
          color={palette.bg}
          uppercase
          letterSpacing={0.5}
        >
          {item.tag}
        </UiText>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <CategoryIcon icon={item.icon} color={item.color} size="sm" />
        <UiText size={17} weight={700} numberOfLines={2} style={{ flex: 1 }}>
          {item.name}
        </UiText>
      </View>
      <View>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "baseline",
            gap: 6,
          }}
        >
          <UiText
            size={heroJarAmountSize(item.bigNum, 40)}
            lineHeight={Math.round(heroJarAmountSize(item.bigNum, 40) * 1.15)}
            weight={700}
            color={item.tone}
          >
            {item.bigNum}
          </UiText>
          <UiText size={18} weight={600} color="tx3">
            ₫
          </UiText>
        </View>
        <UiText size={15} weight={600} color="tx2">
          {item.bigText}
        </UiText>
      </View>
      {item.hasBar ? (
        <View style={{ gap: 4 }}>
          <BudgetBar pct={item.barPct} color={item.tone} />
          <View
            style={{ flexDirection: "row", justifyContent: "space-between" }}
          >
            <UiText
              size={12}
              weight={600}
              color="tx3"
            >{`${item.spent}`}</UiText>
            <UiText
              size={12}
              weight={600}
              color="tx3"
            >{`${item.limit}`}</UiText>
          </View>
        </View>
      ) : null}
      <UiText size={13} color="tx2">
        {item.hint}
      </UiText>
      <Pressable
        accessibilityRole="button"
        onPress={() => onGo(item.actTarget)}
        style={({ pressed }) => ({
          height: 50,
          borderRadius: 16,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed ? tint(palette.acc, 0.9) : palette.acc,
        })}
      >
        <UiText size={16} weight={700} color="accTx">
          {item.act}
        </UiText>
      </Pressable>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Pressable
          accessibilityRole="link"
          onPress={() => onGo(item.linkTarget)}
          style={{ minHeight: 36, justifyContent: "center" }}
        >
          <UiText size={14} weight={700} color="acc">
            {item.linkLabel}
          </UiText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onSnooze}
          style={{ minHeight: 36, justifyContent: "center" }}
        >
          <UiText size={14} weight={600} color="tx3">
            {item.snoozeLabel}
          </UiText>
        </Pressable>
      </View>
    </View>
  );
}

/** Dòng gọn "mục khác": bấm thì mục đó lên thẻ lớn (không rời màn). */
function RestRow({ item, onFocus }: { item: AlertItem; onFocus: () => void }) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Đưa ${item.name} lên đầu: ${item.short}`}
      onPress={onFocus}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 18,
        backgroundColor: pressed ? palette.s2 : palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
      })}
    >
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 999,
          backgroundColor: item.tone === "err" ? palette.err : palette.warn,
        }}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={15} weight={700} numberOfLines={1}>
          {item.name}
        </UiText>
        <UiText size={13} weight={600} color={item.tone}>
          {item.short}
        </UiText>
      </View>
      <UiText size={13} weight={700} color="tx3">
        Xem
      </UiText>
      <UiIcon name="expand_less" size={20} color="tx3" />
    </Pressable>
  );
}

function AlertsSkeleton() {
  return (
    <View
      accessibilityLabel="Đang tải"
      accessibilityRole="progressbar"
      style={{ gap: 10 }}
    >
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={24}
        style={{ padding: 18, gap: 12 }}
      >
        <SkeletonBox width={110} height={22} borderRadius={999} tone="s2" />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <SkeletonBox width={36} height={36} borderRadius={12} tone="s2" />
          <SkeletonBox width="55%" height={18} borderRadius={6} tone="s3" />
        </View>
        <SkeletonBox width="58%" height={40} borderRadius={10} tone="s3" />
        <SkeletonBox width="100%" height={10} borderRadius={999} tone="s2" />
        <SkeletonBox width="100%" height={50} borderRadius={16} tone="s3" />
      </SkeletonBox>
      {[0, 1].map((i) => (
        <SkeletonBox
          key={i}
          tone="s1"
          bordered
          borderRadius={18}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <SkeletonBox width={10} height={10} borderRadius={999} tone="s3" />
          <View style={{ flex: 1, gap: 6 }}>
            <SkeletonBox width="45%" height={15} borderRadius={6} tone="s3" />
            <SkeletonBox width="62%" height={12} borderRadius={5} tone="s2" />
          </View>
          <SkeletonBox width={36} height={14} borderRadius={5} tone="s2" />
        </SkeletonBox>
      ))}
    </View>
  );
}

/** Màn Cảnh báo (PA B): 1 thẻ lớn + các mục khác; xử lý / bỏ qua thì mục kế tiếp tự lên. */
export function AlertsScreen() {
  const router = useRouter();
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const alerts = useAlerts();
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const { top, rest } = pickTop(alerts.visible, focusKey);

  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/hu");
  const go = (t: AlertTarget) =>
    router.push(
      t.params ? { pathname: t.pathname, params: t.params } : t.pathname,
    );
  const padX = Math.max(insets.left, spacing[4]);

  const inner = (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        width: "100%",
        maxWidth: wide ? 560 : undefined,
      }}
    >
      <View
        style={{
          paddingTop: wide ? 24 : insets.top + 8,
          paddingHorizontal: padX,
          paddingBottom: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <IconButton icon="arrow_back" label="Quay lại Hũ" onPress={back} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={20} weight={700} accessibilityRole="header">
            Cảnh báo
          </UiText>
          <UiText size={12} weight={600} color="tx3">
            {alerts.isPending ? "Đang kiểm tra…" : alertsSubtitle(alerts.count)}
          </UiText>
        </View>
      </View>
      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: padX,
          paddingTop: 8,
          paddingBottom: 24,
          gap: 10,
        }}
      >
        {alerts.isError ? (
          <EmptyState
            tone="error"
            icon="cloud_off"
            title="Không tải được cảnh báo"
            description={userMessage(alerts.error)}
            actionLabel="Thử lại"
            actionIcon="refresh"
            onAction={alerts.refetch}
          />
        ) : alerts.isPending ? (
          <AlertsSkeleton />
        ) : (
          <PageTransition variant="content" transitionKey="ready">
            <View style={{ gap: 10 }}>
              {top ? (
                <>
                  <TopCard
                    item={top}
                    onGo={go}
                    onSnooze={() => {
                      alerts.hide(top);
                      setFocusKey(null);
                    }}
                  />
                  {rest.length > 0 ? (
                    <>
                      <UiText
                        size={13}
                        weight={700}
                        color="tx3"
                        uppercase
                        letterSpacing={0.65}
                        style={{ marginTop: 6, marginHorizontal: 2 }}
                      >
                        {`Còn ${rest.length} mục khác`}
                      </UiText>
                      {rest.map((it) => (
                        <RestRow
                          key={it.key}
                          item={it}
                          onFocus={() => setFocusKey(it.key)}
                        />
                      ))}
                    </>
                  ) : null}
                </>
              ) : (
                <View
                  style={{ paddingVertical: 40, alignItems: "center", gap: 8 }}
                >
                  <UiIcon name="task_alt" size={40} color="ok" />
                  <UiText size={15} weight={700}>
                    Không còn gì cần chú ý
                  </UiText>
                </View>
              )}
              {alerts.hidden.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={alerts.restoreAll}
                  style={{
                    marginTop: 4,
                    minHeight: 40,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <UiText size={13} weight={600} color="tx3" align="center">
                    {`Đã ẩn ${alerts.hidden.length} mục trong kỳ này · `}
                    <UiText size={13} weight={600} color="acc">
                      Hiện lại
                    </UiText>
                  </UiText>
                </Pressable>
              ) : null}
            </View>
          </PageTransition>
        )}
      </ScrollColumn>
    </View>
  );

  if (wide) {
    return (
      <DesktopShell>
        <Stack.Screen options={{ headerShown: false }} />
        <PageTransition
          variant="route-push"
          wide
          style={{ flex: 1, minHeight: 0, alignItems: "center" }}
        >
          {inner}
        </PageTransition>
      </DesktopShell>
    );
  }

  return (
    <PageTransition
      variant="route-push"
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: palette.bg,
        alignItems: "center",
      }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      {inner}
    </PageTransition>
  );
}
