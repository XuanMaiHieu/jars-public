import { breakpoints } from "@jars/ui";
import { PageTransition } from "@jars/ui/components";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Platform, useWindowDimensions } from "react-native";
import { DesktopShell } from "../../navigation/desktop-shell";
import { IncomeRulesScreen } from "./income-rules-screen";
import { JarEditFormScreen } from "./jar-edit-sheet";
import { JarGoalFormScreen } from "./jar-goal-sheet";
import { JarTransferScreen } from "./jar-transfer-sheet";

/**
 * Route modal `/hu/form`: điều phối sang các màn Hũ:
 * - `screen=cong-thuc`: Công thức chia thu nhập
 * - `screen=chuyen`: Chuyển giữa các hũ
 * - `screen=muc-tieu`: Tạo / sửa hũ mục tiêu
 * - `screen=sua`: Tạo / sửa hũ chính
 */
export function JarModalRouteScreen() {
  const params = useLocalSearchParams<{
    screen?: string;
    id?: string;
    parentId?: string;
    from?: string;
    to?: string;
    amount?: string;
    note?: string;
  }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/hu");

  const screen = params.screen ?? "sua";
  const amountNum = params.amount ? Number(params.amount) : undefined;

  const content =
    screen === "cong-thuc" ? (
      <IncomeRulesScreen onClose={close} />
    ) : screen === "chuyen" ? (
      <JarTransferScreen
        initialFrom={params.from}
        initialTo={params.to}
        initialAmount={
          amountNum !== undefined && Number.isFinite(amountNum)
            ? amountNum
            : undefined
        }
        initialNote={params.note}
        onClose={close}
      />
    ) : screen === "muc-tieu" ? (
      <JarGoalFormScreen
        editId={params.id}
        initialParentId={params.parentId}
        onClose={close}
      />
    ) : (
      <JarEditFormScreen editId={params.id} onClose={close} />
    );

  if (wide) {
    return (
      <DesktopShell>
        <Stack.Screen options={{ headerShown: false }} />
        <PageTransition
          variant="route-modal"
          wide
          style={{ flex: 1, minHeight: 0 }}
        >
          {content}
        </PageTransition>
      </DesktopShell>
    );
  }

  return (
    <PageTransition variant="route-modal" style={{ flex: 1, minHeight: 0 }}>
      <Stack.Screen options={{ headerShown: false }} />
      {content}
    </PageTransition>
  );
}
