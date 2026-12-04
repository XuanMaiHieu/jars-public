import { breakpoints } from "@jars/ui";
import { PageTransition } from "@jars/ui/components";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TransactionFormContainer } from "../../src/screens/transaction-form";

type TransactionRouteParams = { id: string; month?: string; jarId?: string };

/** Thêm / sửa giao dịch (A-04). `id` = "new" hoặc id giao dịch; `month` do danh sách truyền. */
export default function TransactionScreen() {
  const { id, month, jarId } = useLocalSearchParams<TransactionRouteParams>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Desktop (A-07): form nằm trong panel của tab Tháng → deep link chuyển về đó.
  if (Platform.OS === "web" && width >= breakpoints.desktop) {
    return (
      <Redirect
        href={{
          pathname: "/",
          params: id === "new" ? {} : { tx: id, ...(month ? { month } : {}) },
        }}
      />
    );
  }

  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/");

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <PageTransition
        variant="route-modal"
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
        }}
      >
        <TransactionFormContainer
          key={`${id}:${jarId ?? ""}`}
          id={id}
          month={month}
          initialJarId={jarId}
          onDone={close}
          topInset={Math.max(insets.top, 12)}
          bottomInset={insets.bottom}
        />
      </PageTransition>
    </>
  );
}
