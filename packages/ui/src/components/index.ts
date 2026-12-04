// Component cơ bản (A-01)

// Component phức tạp (A-02)
export * from "./amount-display/amount-display";
export * from "./amount-display/amount-format";
export * from "./amount-display/amount-size";
export * from "./budget-bar/budget-bar";
export * from "./budget-bar/budget-bar-logic";
export { Button, type ButtonProps } from "./button/button";
export {
  type ButtonStyleResult,
  type ButtonVariant,
  getButtonContentColor,
  getButtonStyles,
} from "./button/button-styles";
export * from "./calc-keypad/calc-keypad";
export * from "./calc-keypad/calc-layout";
export * from "./calc-keypad/calc-logic";
export * from "./category-grid/category-grid";
export * from "./category-grid/grid-rows";
export {
  CategoryIcon,
  type CategoryIconProps,
} from "./category-icon/category-icon";
export {
  CATEGORY_ICON_DIMENSIONS,
  type CategoryIconDimensions,
  type CategoryIconSize,
} from "./category-icon/category-icon-sizes";
export * from "./day-header/day-header";
export { Dialog, type DialogProps } from "./dialog/dialog";
export {
  type DialogConfig,
  type DialogVariant,
  resolveDialogConfig,
} from "./dialog/dialog-styles";
export { EmptyState, type EmptyStateProps } from "./empty-state/empty-state";
export {
  type EmptyStateTone,
  type EmptyStateToneConfig,
  resolveEmptyStateTone,
} from "./empty-state/empty-state-logic";
export {
  type FieldStyleState,
  type FieldStyles,
  getFieldStyles,
} from "./input/field-styles";
export { Input, type InputProps } from "./input/input";
export { JarsLogo, type JarsLogoProps } from "./jars-logo/jars-logo";
export * from "./line-chart/line-chart";
export * from "./line-chart/line-chart-logic";
export * from "./month-switcher/month-label";
export * from "./month-switcher/month-switcher";
export * from "./numeric-keypad/keypad-logic";
export * from "./numeric-keypad/numeric-keypad";
export {
  PageTransition,
  type PageTransitionProps,
} from "./page-transition/page-transition";
export {
  type PageTransitionVariant,
  resolveTransitionPreset,
  type TransitionPreset,
  type TransitionPresetInput,
} from "./page-transition/page-transition-logic";
export * from "./responsive-card-grid/responsive-card-grid";
export {
  ResponsiveSheet,
  type ResponsiveSheetProps,
} from "./responsive-sheet/responsive-sheet";
export {
  type ResponsiveSheetLayout,
  type ResponsiveSheetSize,
  responsiveSheetLayout,
} from "./responsive-sheet/responsive-sheet-logic";
export { useSheetEscapeDismiss } from "./responsive-sheet/use-sheet-escape-dismiss";
export * from "./screen-scroll/screen-scroll";
export * from "./screen-scroll/screen-scroll-logic";
export {
  SegmentedControl,
  type SegmentedControlProps,
} from "./segmented-control/segmented-control";
export {
  getSegmentBackground,
  getSegmentTextColor,
  type SegmentedOption,
  type SegmentTone,
} from "./segmented-control/segmented-logic";
// Nền tảng dùng chung: provider/palette (ADR 16), Text, Icon, metrics
export { type FontFamilyProp, resolveFontFamily } from "./shared/font-family";
export * from "./shared/metrics";
export { Pressable, type PressableProps } from "./shared/pressable";
export { resolveUiColor, type UiColor } from "./shared/ui-color";
export {
  type JarsUiContextValue,
  type JarsUiOverrides,
  JarsUiProvider,
  type JarsUiProviderProps,
  useJarsUi,
} from "./shared/ui-context";
export { UiIcon, type UiIconProps } from "./shared/ui-icon";
export { UiText, type UiTextProps } from "./shared/ui-text";
export * from "./sidebar/sidebar";
export {
  SkeletonBox,
  type SkeletonBoxProps,
  SkeletonPulseProvider,
  useSkeletonPulse,
} from "./skeleton/skeleton";
export {
  resolveSkeletonColor,
  SKELETON_CYCLE_MS,
  SKELETON_MAX_OPACITY,
  SKELETON_MIN_OPACITY,
  SKELETON_REDUCED_MOTION_OPACITY,
  type SkeletonTone,
} from "./skeleton/skeleton-logic";
export * from "./summary-card/summary-card";
export * from "./summary-card/summary-fit";
export * from "./summary-card/summary-logic";
export * from "./sync-status-badge/sync-status-badge";
export * from "./tab-bar/tab-bar";
export * from "./tab-bar/tab-bar-logic";
export { TextArea, type TextAreaProps } from "./text-area/text-area";
export {
  createToastScheduler,
  DEFAULT_TOAST_BOTTOM_OFFSET,
  DEFAULT_TOAST_DURATION_MS,
  DEFAULT_TOAST_TOP_OFFSET,
  normalizeToastInput,
  resolveToastBottomOffset,
  resolveToastIcon,
  resolveToastPosition,
  type ToastItem,
  type ToastOptions,
  type ToastPlacement,
  type ToastPosition,
  type ToastScheduler,
  type ToastTone,
  toastIconColor,
} from "./toast/toast-controller";
export {
  type ToastActionsContextValue,
  type ToastContextValue,
  ToastProvider,
  type ToastProviderProps,
  useToast,
  useToastState,
} from "./toast/toast-provider";
export * from "./transaction-row/subline";
export * from "./transaction-row/transaction-row";
