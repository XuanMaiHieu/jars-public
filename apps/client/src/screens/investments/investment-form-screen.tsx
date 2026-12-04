import { breakpoints, spacing } from "@jars/ui";
import {
  Dialog,
  Input,
  ScrollColumn,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import {
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  DateTimeFields,
  DateTimeOverlay,
} from "../transaction-form/date-time-fields";
import { InvestmentFormDesktop } from "./investment-form-desktop";
import {
  InvestmentModeSwitch,
  InvestmentQtyField,
  InvestmentTargetFields,
} from "./investment-form-fields";
import { InvestmentGrowthImpactCard } from "./investment-form-impact";
import {
  InvestmentFormFooter,
  InvestmentFormHeader,
  InvestmentFormShell,
} from "./investment-form-layout";
import { InvestmentMoneyFields } from "./investment-form-money";
import { InvestmentProviderSheet } from "./investment-provider-sheet";
import {
  InvestmentAssetSwitch,
  InvestmentSilverTargetFields,
} from "./investment-silver-fields";
import { InvestmentSilverQtyField } from "./investment-silver-qty-field";
import { useInvestmentForm } from "./use-investment-form";

/** Form Ghi / Sửa Mua / Bán vàng (`V2DauTuGhi` + `V2DesktopDauTuGhi`). */
export function InvestmentFormScreen() {
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const f = useInvestmentForm();

  const overlayNode = f.overlay ? (
    <DateTimeOverlay
      kind={f.overlay.kind}
      anchor={f.overlay.anchor}
      rootHeight={f.rootHeight}
      value={f.occurredAt}
      nowVnIso={f.nowVn}
      onChange={f.setOccurredAt}
      onSwitch={(k) => f.setOverlay((o) => (o ? { ...o, kind: k } : o))}
      onClose={() => f.setOverlay(null)}
    />
  ) : null;

  const deleteDialog = (
    <Dialog
      visible={f.deleteOpen}
      variant="danger"
      title="Xoá lần ghi này?"
      description={
        f.asset === "silver"
          ? "Số lượng đang giữ, vốn bình quân và số dư tiền mặt sẽ được tính lại. Có thể hoàn tác ngay sau khi xoá."
          : "Số chỉ đang giữ, giá vốn bình quân và số dư tiền mặt sẽ được tính lại. Có thể hoàn tác ngay sau khi xoá."
      }
      cancelLabel="Huỷ"
      confirmLabel="Xoá"
      loading={f.deletePending}
      onCancel={() => f.setDeleteOpen(false)}
      onConfirm={() => void f.handleDelete()}
    />
  );

  if (wide) {
    return (
      <View style={{ flex: 1, minHeight: 0 }}>
        <InvestmentFormDesktop f={f} />
        {overlayNode}
        {deleteDialog}
      </View>
    );
  }

  return (
    <InvestmentFormShell>
      <KeyboardAvoidingView
        style={{
          flex: 1,
          minHeight: 0,
          backgroundColor: palette.bg,
        }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          ref={f.rootRef}
          collapsable={false}
          onLayout={(e) => f.setRootHeight(e.nativeEvent.layout.height)}
          style={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            paddingTop: insets.top,
          }}
        >
          <InvestmentFormHeader
            isEdit={f.isEdit}
            mode={f.mode}
            asset={f.asset}
            onClose={f.close}
          />

          <ScrollColumn
            bottom={{ gap: spacing[4] }}
            contentContainerStyle={{
              paddingHorizontal: spacing[4],
              paddingTop: 8,
              gap: 16,
            }}
          >
            {!f.isEdit ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <InvestmentModeSwitch
                    mode={f.mode}
                    onSelect={f.handleModeSelect}
                  />
                </View>
                <InvestmentAssetSwitch
                  asset={f.asset}
                  onSelect={f.handleAssetSelect}
                />
              </View>
            ) : null}

            {f.asset === "silver" ? (
              <>
                <InvestmentSilverTargetFields f={f} />
                <InvestmentSilverQtyField f={f} />
              </>
            ) : (
              <>
                <InvestmentTargetFields
                  mode={f.mode}
                  product={f.product}
                  provider={f.provider}
                  isEdit={f.isEdit}
                  positions={f.positions}
                  quotes={f.quotes}
                  onSelectProduct={f.handleProductSelect}
                  onOpenShopSheet={() => f.setShopSheetOpen(true)}
                />

                <InvestmentQtyField
                  mode={f.mode}
                  qtyText={f.qtyText}
                  availableHeldMilli={f.availableHeldMilli}
                  quickChips={f.quickChips}
                  tenthOptions={f.tenthOptions}
                  submitted={f.submitted}
                  showOversell={f.isFormSeeded}
                  formIssues={f.formIssues}
                  onQtyChange={f.handleQtyChange}
                  onStep={f.handleStep}
                  onSelectChip={f.handleChipSelect}
                  onSelectTenth={f.handleTenthSelect}
                />
              </>
            )}

            <InvestmentMoneyFields
              mode={f.mode}
              asset={f.asset}
              priceText={f.priceText}
              priceHint={f.priceHint}
              totalText={f.totalText}
              submitted={f.submitted}
              amountIssue={f.formIssues.amount}
              onPriceChange={f.handlePriceChange}
              onTotalChange={f.handleTotalChange}
            />

            <DateTimeFields
              value={f.occurredAt}
              nowVnIso={f.nowVn}
              rootRef={f.rootRef}
              onOpen={(kind, anchor) => f.setOverlay({ kind, anchor })}
            />

            <Input
              accessibilityLabel="Ghi chú"
              placeholder="Ghi chú"
              value={f.note}
              onChangeText={f.setNote}
            />

            <InvestmentGrowthImpactCard
              growthImpact={f.growthImpact}
              sellPnl={f.sellPnl}
              asset={f.asset}
            />

            {f.saveError ? (
              <UiText
                size={13}
                weight={700}
                color="err"
                accessibilityRole="alert"
              >
                {f.saveError}
              </UiText>
            ) : null}
          </ScrollColumn>

          <InvestmentFormFooter
            bottomInset={insets.bottom}
            isEdit={f.isEdit}
            canDelete={Boolean(f.isEdit && f.editingEntry)}
            ctaLabel={f.ctaLabel}
            busy={f.busy}
            canSubmit={f.canSubmit}
            onSave={() => void f.handleSave()}
            onOpenDelete={() => f.setDeleteOpen(true)}
          />

          {overlayNode}

          <InvestmentProviderSheet
            visible={f.shopSheetOpen}
            mode={f.mode}
            product={f.product}
            provider={f.provider}
            quotes={f.quotes}
            positions={f.positions}
            onSelect={f.handleProviderSelect}
            onClose={() => f.setShopSheetOpen(false)}
          />

          {deleteDialog}
        </View>
      </KeyboardAvoidingView>
    </InvestmentFormShell>
  );
}
