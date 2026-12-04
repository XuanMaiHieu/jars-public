import { breakpoints, SCRIM } from "@jars/ui";
import {
  Button,
  type CalcKey,
  CalcKeypad,
  hasOperator,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
} from "@jars/ui/components";
import { Modal, useWindowDimensions, View } from "react-native";
import { IncomeSplitRows } from "./income-split-rows";
import { IncomeSplitSummary } from "./income-split-summary";
import { vnd } from "./jar-shared";
import {
  dismissIncomeSplit,
  type PendingIncomeSplitRequest,
  usePendingIncomeSplit,
} from "./pending-split-store";
import { useIncomeSplit } from "./use-income-split";

/** Mount một lần ở màn Tháng / Hũ / Tìm kiếm để tự bật sheet chia khi có yêu cầu. */
export function IncomeSplitHost() {
  const request = usePendingIncomeSplit();
  if (!request) return null;
  return (
    <IncomeSplitSheet
      key={request.txId}
      request={request}
      onClose={dismissIncomeSplit}
    />
  );
}

/** Khung sheet chia thu, lắp dữ liệu và thao tác từ useIncomeSplit. */
export function IncomeSplitSheet({
  request,
  onClose,
}: {
  request: PendingIncomeSplitRequest;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  const { width, height: windowHeight } = useWindowDimensions();
  const wide = width >= breakpoints.desktop;
  const splitState = useIncomeSplit({ request, onClose });
  useSheetEscapeDismiss(true, onClose);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: SCRIM,
          justifyContent: wide ? "center" : "flex-end",
          alignItems: wide ? "center" : "stretch",
        }}
      >
        <View
          accessibilityViewIsModal
          accessibilityLabel={`Chia ${vnd(splitState.incomeAmount)}`}
          style={{
            width: wide ? 460 : "100%",
            maxHeight: wide ? "90%" : "92%",
            borderRadius: 26,
            borderBottomLeftRadius: wide ? 26 : 0,
            borderBottomRightRadius: wide ? 26 : 0,
            backgroundColor: palette.s1,
            borderWidth: 1,
            borderColor: palette.bd,
            overflow: "hidden",
          }}
        >
          <IncomeSplitHeader
            wide={wide}
            incomeAmount={splitState.incomeAmount}
            incomeTitle={splitState.incomeTitle}
            subTitle={splitState.subTitle}
            onClose={onClose}
          />
          <ScrollColumn
            style={{ maxHeight: splitState.editingJarId ? 240 : 420 }}
            contentContainerStyle={{
              paddingHorizontal: 16,
              gap: 10,
              paddingBottom: 8,
            }}
          >
            <IncomeSplitRows
              editingJarId={splitState.editingJarId}
              error={splitState.previewQuery.error}
              hasError={splitState.previewQuery.isError}
              expr={splitState.expr}
              loading={splitState.previewQuery.isPending}
              openJars={splitState.openJars}
              previewRuleId={splitState.preview?.ruleId}
              split={splitState.split}
              onStartEdit={splitState.startEditRow}
            />
            {splitState.split && splitState.preview?.ruleId !== null ? (
              <IncomeSplitSummary
                editingJarId={splitState.editingJarId}
                hasEdits={splitState.hasEdits}
                incomeAmount={splitState.incomeAmount}
                split={splitState.split}
                onResetAll={splitState.resetAll}
              />
            ) : null}
          </ScrollColumn>
          {splitState.editingJarId && splitState.editingRow ? (
            <IncomeSplitKeypad
              name={splitState.editingRow.name}
              defaultAmount={splitState.editingRow.defaultAmount}
              equalsDisabled={!hasOperator(splitState.expr)}
              keyHeight={Math.min(
                44,
                Math.max(36, Math.floor(windowHeight * 0.055)),
              )}
              onEquals={splitState.equals}
              onKey={splitState.pressKey}
              onReset={splitState.resetOne}
              onSave={() => splitState.setEditingJarId(null)}
            />
          ) : null}
          <View
            style={{
              flexDirection: "row",
              gap: 10,
              padding: 16,
              paddingTop: 10,
              backgroundColor: palette.s1,
            }}
          >
            <Button
              label="Để sau"
              variant="secondary"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <Button
              label="Chia"
              iconName="call_split"
              loading={splitState.applyMutation.isPending}
              disabled={!splitState.split?.canApply}
              onPress={splitState.submit}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function IncomeSplitHeader({
  wide,
  incomeAmount,
  incomeTitle,
  subTitle,
  onClose,
}: {
  wide: boolean;
  incomeAmount: number;
  incomeTitle: string;
  subTitle: string;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View style={{ padding: 16, paddingTop: 10, paddingBottom: 6, gap: 8 }}>
      {!wide ? (
        <View
          style={{
            alignSelf: "center",
            width: 40,
            height: 4,
            borderRadius: 2,
            backgroundColor: palette.bd,
          }}
        />
      ) : null}
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={20} weight={700}>
            {`Chia ${vnd(incomeAmount)} `}
            <UiText
              size={16}
              weight={700}
              color="tx3"
            >{`· ${incomeTitle}`}</UiText>
          </UiText>
          <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
            {subTitle}
          </UiText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng, để sau"
          onPress={onClose}
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: palette.s2,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="close" size={20} color="tx" />
        </Pressable>
      </View>
    </View>
  );
}

function IncomeSplitKeypad({
  name,
  defaultAmount,
  equalsDisabled,
  keyHeight,
  onEquals,
  onKey,
  onReset,
  onSave,
}: {
  name: string;
  defaultAmount: number;
  equalsDisabled: boolean;
  keyHeight: number;
  onEquals: () => void;
  onKey: (key: CalcKey) => void;
  onReset: () => void;
  onSave: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{ borderTopWidth: 1, borderTopColor: palette.bd, paddingTop: 8 }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          gap: 6,
          paddingHorizontal: 16,
          paddingBottom: 6,
        }}
      >
        <UiText
          size={12}
          weight={700}
          color="tx3"
        >{`Sửa ${name} · chỉ lần này`}</UiText>
        <Pressable accessibilityRole="button" onPress={onReset}>
          <UiText
            size={12}
            weight={700}
            color="acc"
          >{`Về ${vnd(defaultAmount)}`}</UiText>
        </Pressable>
      </View>
      <CalcKeypad
        onKey={onKey}
        onEquals={onEquals}
        onSave={onSave}
        equalsDisabled={equalsDisabled}
        saveLabel="Xong dòng này"
        keyHeight={keyHeight}
      />
    </View>
  );
}
