import { breakpoints } from "@jars/ui";
import { PageTransition } from "@jars/ui/components";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Platform, useWindowDimensions } from "react-native";
import { MonthScreen } from "../../src/screens/month/month-screen";
import { TransactionFormContainer } from "../../src/screens/transaction-form";

/**
 * Tab Tháng. Mobile / tablet: chỉ danh sách (bấm hàng → màn `/giao-dich/<id>`).
 * Web ≥ 1024 (A-07): panel phải luôn hiện, mặc định là form "thêm mới" trống;
 * bấm hàng → sửa giao dịch đó trong panel, URL phản ánh bằng `?tx=<id>&month=<YYYY-MM>`.
 */
export default function MonthRoute() {
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  if (!wide) return <MonthScreen />;
  return <DesktopMonth />;
}

function DesktopMonth() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tx?: string;
    month?: string;
    jarId?: string;
  }>();
  const txId = typeof params.tx === "string" && params.tx ? params.tx : null;
  const month = typeof params.month === "string" ? params.month : undefined;
  const jarId =
    typeof params.jarId === "string" && params.jarId ? params.jarId : undefined;
  // Đổi nonce để dựng lại form trống sau khi lưu / xoá / đóng.
  const [nonce, setNonce] = useState(0);

  const reset = useCallback(() => {
    router.setParams({ tx: undefined, month: undefined, jarId: undefined });
    setNonce((n) => n + 1);
  }, [router]);

  const id = txId ?? "new";
  return (
    <MonthScreen
      selectedId={txId ?? undefined}
      onOpenTransaction={(openId, m) =>
        router.setParams({ tx: openId, month: m })
      }
      onAddTransaction={() => {
        if (txId) reset();
        else setNonce((n) => n + 1);
      }}
      sidePanel={
        <PageTransition
          variant="panel"
          transitionKey={`${id}:${nonce}`}
          wide
          style={{ flex: 1, minHeight: 0 }}
        >
          <TransactionFormContainer
            key={`${id}:${jarId ?? ""}:${nonce}`}
            id={id}
            month={month}
            initialJarId={jarId}
            variant="panel"
            onDone={reset}
          />
        </PageTransition>
      }
    />
  );
}
