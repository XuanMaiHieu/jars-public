import { APP_NAME } from "@jars/core";
import {
  breakpoints,
  FONT_CATALOG,
  type FontEntry,
  fontFamilyName,
  getFont,
  radius,
  spacing,
  THEME_LABELS,
  THEME_PREFERENCES,
  type ThemePreference,
} from "@jars/ui";
import {
  fontSize,
  JarsLogo,
  Pressable,
  ScrollColumn,
  SegmentedControl,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IS_DEV_BUILD } from "../../brand/app-env";
import { userMessage } from "../../data/errors";
import { useSyncNow, useSyncStatusQuery } from "../../data/queries";
import { useFont } from "../../fonts/font-provider";
import { formatSyncResultToast } from "../../sync/sync-badge";
import { useSyncStatus } from "../../sync/use-sync-status";
import { useTheme } from "../../theme/theme-provider";
import { screenState } from "../../ui/screen-state";
import { FontPickerModal, FontPickerPanel } from "./font-picker";
import { desktopQuickFonts } from "./settings-logic";
import { SyncCard } from "./sync-card";

const THEME_OPTIONS = THEME_PREFERENCES.map((value) => ({
  value,
  label: THEME_LABELS[value],
}));

function QuickFontCard({
  entry,
  active,
  pending,
  onPick,
}: {
  entry: FontEntry;
  active: boolean;
  pending: boolean;
  onPick: (id: string) => void;
}) {
  const { palette } = useJarsUi();
  const font = useFont();
  const previewReady = font.isLoaded(entry.id, 600);

  useEffect(() => {
    void font.loadPreview(entry.id);
  }, [font.loadPreview, entry.id]);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={entry.name}
      accessibilityState={{
        selected: active,
        checked: active,
        disabled: pending,
      }}
      disabled={pending}
      onPress={() => onPick(entry.id)}
      style={({ pressed, hovered }) => ({
        flex: 1,
        minWidth: 0,
        minHeight: 60,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: pressed || hovered ? palette.s3 : palette.s2,
        borderWidth: active ? 2 : 1,
        borderColor: active ? palette.acc : palette.bd,
        gap: 2,
      })}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[2],
        }}
      >
        <UiText
          size={20}
          lineHeight={26}
          weight={700}
          fontFamily={previewReady ? fontFamilyName(entry.id, 600) : undefined}
        >
          Aa ₫
        </UiText>
        {pending ? (
          <ActivityIndicator size="small" color={palette.acc} />
        ) : null}
      </View>
      <UiText
        size={13}
        lineHeight={18}
        weight={600}
        color="tx2"
        numberOfLines={1}
        fontFamily={previewReady ? fontFamilyName(entry.id, 600) : undefined}
      >
        {entry.name}
      </UiText>
    </Pressable>
  );
}

function DesktopQuickFontGrid({ onOpenAll }: { onOpenAll: () => void }) {
  const { palette } = useJarsUi();
  const font = useFont();
  const { showToast } = useToast();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const quickFonts = desktopQuickFonts(FONT_CATALOG, font.fontId, 8);

  const pairs: FontEntry[][] = [];
  for (let i = 0; i < quickFonts.length; i += 2) {
    pairs.push(quickFonts.slice(i, i + 2));
  }

  const pick = async (id: string) => {
    if (pendingId !== null) return;
    setPendingId(id);
    try {
      await font.setFontId(id);
    } catch {
      showToast({
        message: "Không tải được phông chữ này. Vui lòng thử lại.",
        tone: "error",
      });
    } finally {
      setPendingId(null);
    }
  };

  return (
    <View style={{ gap: spacing[2] }}>
      <UiText
        size={fontSize.small}
        weight={600}
        color="tx2"
        style={{ paddingTop: spacing[1] }}
      >
        Phông chữ
      </UiText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Phông chữ"
        style={{ gap: spacing[2] }}
      >
        {pairs.map((pair, idx) => (
          <View
            key={pair.map((f) => f.id).join("-") || String(idx)}
            style={{ flexDirection: "row", gap: spacing[2] }}
          >
            {pair.map((entry) => (
              <QuickFontCard
                key={entry.id}
                entry={entry}
                active={font.fontId === entry.id}
                pending={pendingId === entry.id}
                onPick={(id) => void pick(id)}
              />
            ))}
          </View>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Xem đủ 21 font"
        onPress={onOpenAll}
        style={({ pressed, hovered }) => ({
          minHeight: 44,
          borderRadius: radius.md,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed || hovered ? palette.s2 : "transparent",
        })}
      >
        <UiText size={14} weight={700} color="acc">
          {`Xem đủ ${FONT_CATALOG.length} font`}
        </UiText>
      </Pressable>
    </View>
  );
}

function InfoCard({ wide }: { wide: boolean }) {
  const { palette } = useJarsUi();
  const appName = Constants.expoConfig?.name ?? APP_NAME;
  const version = Constants.expoConfig?.version ?? "0.1.0";
  const sourceLabel = Platform.OS === "web" ? "Web" : "Android";
  const storageLabel =
    Platform.OS === "web" ? "Server · SQLite" : "Thiết bị · SQLite";

  return (
    <View
      accessibilityLabel="Thông tin"
      style={{
        borderRadius: wide ? radius.xl : radius.lg,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: wide ? spacing[4] : spacing[3],
          paddingVertical: wide ? 14 : spacing[3],
        }}
      >
        <UiText size={14} color="tx2">
          Ứng dụng
        </UiText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <JarsLogo size={28} ribbon={IS_DEV_BUILD ? "dev" : undefined} />
          <UiText size={14} weight={700}>
            {`${appName} · v${version}`}
          </UiText>
        </View>
      </View>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: wide ? spacing[4] : spacing[3],
          paddingVertical: wide ? 14 : spacing[3],
          borderTopWidth: 1,
          borderTopColor: palette.bd,
        }}
      >
        <UiText size={14} color="tx2">
          Nguồn
        </UiText>
        <UiText size={14} weight={700}>
          {`${sourceLabel} · ${storageLabel}`}
        </UiText>
      </View>
    </View>
  );
}

function SettingsBody() {
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const router = useRouter();
  const { preference, setPreference } = useTheme();
  const font = useFont();
  const { status, badge, online } = useSyncStatus();
  const syncQuery = useSyncStatusQuery();
  const syncNow = useSyncNow();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.desktop;
  const [fontPickerOpen, setFontPickerOpen] = useState(false);

  const currentFontName = getFont(font.fontId)?.name ?? "Nunito";
  const syncing = syncNow.isPending || status?.running === true;
  const syncViewState = screenState({
    isPending: syncQuery.isPending,
    isError: syncQuery.isError,
    isFetching: syncQuery.isFetching,
    data: syncQuery.data,
    isEmpty: (s) => s.recentLogs.length === 0,
  });
  const syncErrorMessage = syncQuery.isError
    ? userMessage(syncQuery.error)
    : null;

  const handleSyncNow = async () => {
    try {
      const result = await syncNow.mutateAsync();
      const toast = formatSyncResultToast(result);
      showToast({ message: toast.message, tone: toast.tone });
    } catch (err) {
      showToast({ message: userMessage(err), tone: "error" });
    }
  };

  const padH = wide ? spacing[6] : spacing[4];

  const padLeft = Math.max(insets.left, padH);
  const padRight = Math.max(insets.right, padH);
  const gap = wide ? spacing[5] : 18;

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      {/* Tiêu đề đứng yên; phần dưới cuộn (desktop: mỗi cột một vùng cuộn riêng). */}
      <View
        style={{
          paddingTop: insets.top + (wide ? spacing[6] : spacing[5]),
          paddingBottom: gap,
          paddingLeft: padLeft,
          paddingRight: padRight,
        }}
      >
        <UiText
          accessibilityRole="header"
          size={wide ? fontSize.titleDesktop : 24}
          lineHeight={wide ? 32 : 30}
          weight={700}
        >
          Cài đặt
        </UiText>
      </View>

      {wide ? (
        <View
          style={{
            flex: 1,
            minHeight: 0,
            flexDirection: "row",
            gap: spacing[6],
            paddingLeft: padLeft,
            paddingRight: padRight,
          }}
        >
          <ScrollColumn style={{ flex: 3, minWidth: 340 }}>
            <SyncCard
              wide
              status={status}
              badge={badge}
              online={online}
              syncing={syncing}
              state={syncViewState}
              errorMessage={syncErrorMessage}
              onRetry={() => {
                void syncQuery.refetch();
              }}
              onSyncNow={() => void handleSyncNow()}
            />
          </ScrollColumn>
          <ScrollColumn
            style={{ flex: 2, minWidth: 320 }}
            contentContainerStyle={{ gap: spacing[4] }}
          >
            {fontPickerOpen ? (
              <FontPickerPanel onClose={() => setFontPickerOpen(false)} />
            ) : (
              <>
                <View
                  accessibilityLabel="Giao diện"
                  style={{
                    padding: spacing[5],
                    borderRadius: radius.xl,
                    backgroundColor: palette.s1,
                    borderWidth: 1,
                    borderColor: palette.bd,
                    gap: spacing[3],
                  }}
                >
                  <UiText size={16} weight={700}>
                    Giao diện
                  </UiText>
                  <SegmentedControl<ThemePreference>
                    accessibilityLabel="Chế độ màu"
                    options={THEME_OPTIONS}
                    value={preference}
                    onChange={setPreference}
                  />
                  <DesktopQuickFontGrid
                    onOpenAll={() => setFontPickerOpen(true)}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Công thức chia thu nhập"
                  onPress={() =>
                    router.push({
                      pathname: "/hu/form",
                      params: { screen: "cong-thuc" },
                    })
                  }
                  style={({ pressed, hovered }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing[3],
                    padding: spacing[4],
                    borderRadius: radius.xl,
                    backgroundColor:
                      pressed || hovered ? palette.s2 : palette.s1,
                    borderWidth: 1,
                    borderColor: palette.bd,
                  })}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 13,
                      backgroundColor: palette.s2,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <UiIcon name="tune" size={22} color="acc" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <UiText size={15} weight={700}>
                      Công thức chia thu nhập
                    </UiText>
                    <UiText size={12} color="tx3">
                      Chia lương, thưởng và thu nhập khác vào các hũ
                    </UiText>
                  </View>
                  <UiIcon name="chevron_right" size={20} color="tx3" />
                </Pressable>
                <InfoCard wide />
              </>
            )}
          </ScrollColumn>
        </View>
      ) : (
        <ScrollColumn
          contentContainerStyle={{
            paddingLeft: padLeft,
            paddingRight: padRight,
            gap,
          }}
        >
          <SyncCard
            wide={false}
            status={status}
            badge={badge}
            online={online}
            syncing={syncing}
            state={syncViewState}
            errorMessage={syncErrorMessage}
            onRetry={() => {
              void syncQuery.refetch();
            }}
            onSyncNow={() => void handleSyncNow()}
          />

          <View accessibilityLabel="Giao diện" style={{ gap: 10 }}>
            <UiText
              size={13}
              weight={700}
              color="tx2"
              style={{ paddingHorizontal: 2 }}
            >
              Giao diện
            </UiText>
            <SegmentedControl<ThemePreference>
              accessibilityLabel="Chế độ màu"
              options={THEME_OPTIONS}
              value={preference}
              onChange={setPreference}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Phông chữ, đang dùng ${currentFontName}`}
              onPress={() => setFontPickerOpen(true)}
              style={({ pressed, hovered }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: spacing[3],
                minHeight: 64,
                padding: spacing[3],
                borderRadius: radius.lg,
                backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
                borderWidth: 1,
                borderColor: palette.bd,
              })}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 13,
                  backgroundColor: palette.s2,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <UiIcon name="text_fields" size={22} color="tx" />
              </View>
              <UiText size={15} weight={700} style={{ flex: 1 }}>
                Phông chữ
              </UiText>
              <UiText size={14} color="tx2">
                {currentFontName}
              </UiText>
              <UiIcon name="chevron_right" size={20} color="tx3" />
            </Pressable>
          </View>

          <View accessibilityLabel="Quản lý" style={{ gap: 10 }}>
            <UiText
              size={13}
              weight={700}
              color="tx2"
              style={{ paddingHorizontal: 2 }}
            >
              Quản lý
            </UiText>
            <View
              style={{
                borderRadius: radius.lg,
                backgroundColor: palette.s1,
                borderWidth: 1,
                borderColor: palette.bd,
                overflow: "hidden",
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Danh mục"
                onPress={() => router.push("/danh-muc")}
                style={({ pressed, hovered }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[3],
                  minHeight: 64,
                  padding: spacing[3],
                  backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
                })}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 13,
                    backgroundColor: palette.s2,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UiIcon name="category" size={22} color="acc" />
                </View>
                <UiText size={15} weight={700} style={{ flex: 1 }}>
                  Danh mục
                </UiText>
                <UiIcon name="chevron_right" size={20} color="tx3" />
              </Pressable>
              <View style={{ height: 1, backgroundColor: palette.bd }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Công thức chia thu nhập"
                onPress={() =>
                  router.push({
                    pathname: "/hu/form",
                    params: { screen: "cong-thuc" },
                  })
                }
                style={({ pressed, hovered }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[3],
                  minHeight: 64,
                  padding: spacing[3],
                  backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
                })}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 13,
                    backgroundColor: palette.s2,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UiIcon name="tune" size={22} color="acc" />
                </View>
                <UiText size={15} weight={700} style={{ flex: 1 }}>
                  Công thức chia thu nhập
                </UiText>
                <UiIcon name="chevron_right" size={20} color="tx3" />
              </Pressable>
            </View>
          </View>

          <InfoCard wide={false} />

          <FontPickerModal
            visible={fontPickerOpen}
            onClose={() => setFontPickerOpen(false)}
          />
        </ScrollColumn>
      )}
    </View>
  );
}

/** Tab Cài đặt (FR-14…FR-18b): trạng thái đồng bộ thật, giao diện, phông chữ, thông tin. */
export function SettingsScreen() {
  return <SettingsBody />;
}
