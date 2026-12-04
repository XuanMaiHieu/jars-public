import type { SyncLogEntry, SyncStatus } from "@jars/core";
import { radius, spacing } from "@jars/ui";
import {
  Button,
  EmptyState,
  fontSize,
  SyncStatusBadge,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import {
  formatLogTime,
  formatOriginLabel,
  recentSyncLogs,
  type SyncBadgeInfo,
  summarizeConflicts,
} from "../../sync/sync-badge";
import type { ScreenState } from "../../ui/screen-state";

export interface SyncCardProps {
  wide: boolean;
  status: SyncStatus | undefined;
  badge: SyncBadgeInfo;
  online: boolean;
  syncing: boolean;
  onSyncNow: () => void;
  state?: ScreenState | undefined;
  errorMessage?: string | null | undefined;
  onRetry?: (() => void) | undefined;
}

function StatusDot({ ok }: { ok: boolean }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: ok ? palette.ok : palette.err,
      }}
    />
  );
}

function MobileLogRow({ entry }: { entry: SyncLogEntry }) {
  const { palette } = useJarsUi();
  const ok = entry.status === "ok";
  return (
    <View
      style={{
        paddingVertical: spacing[2],
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        gap: spacing[1],
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[2],
        }}
      >
        <StatusDot ok={ok} />
        <UiText
          size={fontSize.small}
          weight={600}
          color="tx2"
          style={{ minWidth: 88 }}
        >
          {formatLogTime(entry.at)}
        </UiText>
        <UiText
          size={fontSize.small}
          color="tx2"
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {formatOriginLabel(entry.origin)}
        </UiText>
        <UiText size={fontSize.small} weight={700} color={ok ? "tx" : "err"}>
          {ok ? `↓${entry.pulled} ↑${entry.pushed}` : "Lỗi"}
        </UiText>
      </View>
      {entry.error ? (
        <UiText
          size={fontSize.small}
          color="err"
          style={{ paddingLeft: spacing[4] }}
        >
          {entry.error}
        </UiText>
      ) : null}
      {entry.conflicts > 0 ? (
        <UiText
          size={fontSize.small}
          color="acc"
          style={{ paddingLeft: spacing[4] }}
        >
          {`Xung đột: ${entry.conflicts}`}
        </UiText>
      ) : null}
    </View>
  );
}

function DesktopLogTable({ logs }: { logs: readonly SyncLogEntry[] }) {
  const { palette } = useJarsUi();
  return (
    <View style={{ gap: spacing[1] }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[2],
          paddingVertical: spacing[2],
        }}
      >
        <UiText
          size={fontSize.overline}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.6}
          style={{ flex: 2 }}
        >
          Thời gian
        </UiText>
        <UiText
          size={fontSize.overline}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.6}
          style={{ flex: 1 }}
        >
          Nguồn
        </UiText>
        <UiText
          size={fontSize.overline}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.6}
          align="right"
          style={{ width: 44 }}
        >
          Kéo
        </UiText>
        <UiText
          size={fontSize.overline}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.6}
          align="right"
          style={{ width: 44 }}
        >
          Đẩy
        </UiText>
        <UiText
          size={fontSize.overline}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.6}
          align="right"
          style={{ flex: 2 }}
        >
          Kết quả
        </UiText>
      </View>
      {logs.map((entry) => {
        const ok = entry.status === "ok";
        return (
          <View
            key={`${entry.at}-${entry.deviceId}-${entry.pulled}-${entry.pushed}-${entry.durationMs}`}
            style={{
              paddingVertical: spacing[2],
              borderTopWidth: 1,
              borderTopColor: palette.bd,
              gap: spacing[1],
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing[2],
              }}
            >
              <UiText
                size={fontSize.small}
                weight={600}
                color="tx2"
                numberOfLines={1}
                style={{ flex: 2 }}
              >
                {formatLogTime(entry.at)}
              </UiText>
              <UiText
                size={fontSize.small}
                color="tx"
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {formatOriginLabel(entry.origin)}
              </UiText>
              <UiText
                size={fontSize.small}
                color="tx"
                align="right"
                style={{ width: 44 }}
              >
                {ok ? String(entry.pulled) : "—"}
              </UiText>
              <UiText
                size={fontSize.small}
                color="tx"
                align="right"
                style={{ width: 44 }}
              >
                {ok ? String(entry.pushed) : "—"}
              </UiText>
              <View
                style={{
                  flex: 2,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  gap: 6,
                }}
              >
                <StatusDot ok={ok} />
                <UiText
                  size={fontSize.small}
                  weight={700}
                  color={ok ? "ok" : "err"}
                  numberOfLines={1}
                >
                  {ok ? "Thành công" : "Lỗi"}
                </UiText>
              </View>
            </View>
            {entry.error ? (
              <UiText size={fontSize.small} color="err">
                {entry.error}
              </UiText>
            ) : null}
            {entry.conflicts > 0 ? (
              <UiText size={fontSize.small} color="acc">
                {`Xung đột: ${entry.conflicts}`}
              </UiText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function SyncCardSkeleton({ wide }: { wide: boolean }) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityLabel="Đang tải trạng thái đồng bộ"
      accessibilityRole="progressbar"
      style={{ gap: wide ? spacing[4] : spacing[3] }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[3],
        }}
      >
        <View
          style={{
            width: wide ? 48 : 44,
            height: wide ? 48 : 44,
            borderRadius: wide ? 16 : 14,
            backgroundColor: palette.s2,
          }}
        />
        <View style={{ flex: 1, gap: 6 }}>
          <View
            style={{
              width: 140,
              height: 16,
              borderRadius: 6,
              backgroundColor: palette.s3,
            }}
          />
          <View
            style={{
              width: 200,
              height: 12,
              borderRadius: 6,
              backgroundColor: palette.s2,
            }}
          />
        </View>
      </View>
      <View
        style={{
          height: 46,
          borderRadius: radius.button,
          backgroundColor: palette.s2,
        }}
      />
      <View style={{ gap: spacing[2], paddingTop: spacing[1] }}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[2],
              paddingVertical: spacing[2],
              borderTopWidth: 1,
              borderTopColor: palette.bd,
            }}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: palette.s3,
              }}
            />
            <View
              style={{
                width: 84,
                height: 12,
                borderRadius: 6,
                backgroundColor: palette.s3,
              }}
            />
            <View
              style={{
                flex: 1,
                height: 12,
                borderRadius: 6,
                backgroundColor: palette.s2,
              }}
            />
            <View
              style={{
                width: 56,
                height: 12,
                borderRadius: 6,
                backgroundColor: palette.s3,
              }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Khối Đồng bộ trong màn Cài đặt: trạng thái thực, nút Đồng bộ ngay, xung đột và 5 dòng log gần nhất. */
export function SyncCard({
  wide,
  status,
  badge,
  online,
  syncing,
  onSyncNow,
  state = "ready",
  errorMessage,
  onRetry,
}: SyncCardProps) {
  const { palette } = useJarsUi();
  const logs = recentSyncLogs(status?.recentLogs ?? [], 5);
  const conflicts = summarizeConflicts(status?.conflicts);
  const fullError =
    badge.status === "error"
      ? (status?.blockedReason ??
        (status?.lastResult?.ok === false ? status.lastResult.error : null))
      : null;
  const syncDisabled = !online || status?.configured === false;

  if (state === "loading") {
    return (
      <View
        accessibilityLabel="Đồng bộ"
        style={{
          padding: wide ? spacing[5] : spacing[4],
          borderRadius: radius.xl,
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
        }}
      >
        <SyncCardSkeleton wide={wide} />
      </View>
    );
  }

  if (state === "error") {
    return (
      <View
        accessibilityLabel="Đồng bộ"
        style={{
          padding: wide ? spacing[5] : spacing[4],
          borderRadius: radius.xl,
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
        }}
      >
        <EmptyState
          tone="error"
          icon="cloud_off"
          title="Không tải được trạng thái đồng bộ"
          description={errorMessage ?? "Đã xảy ra lỗi. Vui lòng thử lại."}
          actionLabel={onRetry ? "Thử lại" : undefined}
          actionIcon={onRetry ? "refresh" : undefined}
          onAction={onRetry}
          style={{ padding: spacing[3] }}
        />
      </View>
    );
  }

  const badgeView = (
    <SyncStatusBadge
      variant="card"
      status={badge.status}
      label={badge.label}
      detail={badge.detail}
    />
  );

  const syncButton = (
    <Button
      label="Đồng bộ ngay"
      iconName="sync"
      variant="secondary"
      fullWidth={!wide}
      loading={syncing}
      disabled={syncDisabled}
      onPress={onSyncNow}
    />
  );

  return (
    <View
      accessibilityLabel="Đồng bộ"
      style={{
        padding: wide ? spacing[5] : spacing[4],
        borderRadius: radius.xl,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: wide ? spacing[4] : spacing[3],
      }}
    >
      {wide ? (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: spacing[3],
          }}
        >
          <View style={{ flex: 1, minWidth: 200 }}>{badgeView}</View>
          {syncButton}
        </View>
      ) : (
        <>
          {badgeView}
          {syncButton}
        </>
      )}

      {!online ? (
        <UiText size={fontSize.small} color="tx3">
          Cần có mạng để đồng bộ
        </UiText>
      ) : null}

      {fullError && fullError !== badge.detail ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: spacing[2],
            padding: spacing[3],
            borderRadius: radius.md,
            backgroundColor: palette.s2,
          }}
        >
          <UiIcon name="error" size={18} color="err" />
          <UiText size={fontSize.small} color="err" style={{ flex: 1 }}>
            {fullError}
          </UiText>
        </View>
      ) : null}

      {conflicts.total > 0 ? (
        <View
          style={{
            padding: spacing[3],
            borderRadius: radius.md,
            backgroundColor: palette.s2,
            gap: spacing[1],
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[2],
            }}
          >
            <UiIcon name="warning" size={18} color="acc" />
            <UiText size={fontSize.small} weight={700}>
              {`Xung đột lần gần nhất: ${conflicts.total}`}
            </UiText>
          </View>
          {conflicts.items.map((c) => (
            <UiText key={c.reason} size={fontSize.small} color="tx2">
              {`• ${c.label}: ${c.count}`}
            </UiText>
          ))}
        </View>
      ) : null}

      <View style={{ gap: spacing[1] }}>
        <UiText
          size={fontSize.overline}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.7}
        >
          {wide ? "Lịch sử đồng bộ" : "Gần đây"}
        </UiText>
        {logs.length === 0 ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[3],
              padding: spacing[3],
              borderRadius: radius.md,
              backgroundColor: palette.s2,
            }}
          >
            <UiIcon name="history" size={20} color="tx3" />
            <View style={{ flex: 1, gap: 2 }}>
              <UiText size={fontSize.small} weight={700} color="tx2">
                Chưa có lịch sử đồng bộ
              </UiText>
              <UiText size={fontSize.small} color="tx3">
                Bấm “Đồng bộ ngay” để đối chiếu với Google Sheet.
              </UiText>
            </View>
          </View>
        ) : wide ? (
          <DesktopLogTable logs={logs} />
        ) : (
          <View>
            {logs.map((entry) => (
              <MobileLogRow
                key={`${entry.at}-${entry.deviceId}-${entry.pulled}-${entry.pushed}-${entry.durationMs}`}
                entry={entry}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
