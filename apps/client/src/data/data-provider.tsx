import type { DataService } from "@jars/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Pressable, View } from "react-native";
import { onSyncCycle, pulledData } from "../sync/sync-events";
import { AppBootView } from "../ui/app-boot";
import { AppText } from "../ui/app-text";
import { userMessage } from "./errors";
import { getDataService } from "./get-data-service";
import { invalidateDataQueries } from "./query-keys";

type State =
  | { status: "loading" }
  | { status: "ready"; service: DataService }
  | { status: "error"; message: string };

const DataServiceContext = createContext<DataService | null>(null);

export function useDataService(): DataService {
  const service = useContext(DataServiceContext);
  if (!service) throw new Error("useDataService outside <DataProvider>");
  return service;
}

/**
 * Opens the platform DataService (native: runs migrations first) and only then
 * renders children, so data screens never see a half-migrated database.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 15_000 } },
      }),
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the start-up on "Thử lại".
  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    getDataService().then(
      (service) => {
        if (!cancelled) setState({ status: "ready", service });
      },
      (e: unknown) => {
        if (!cancelled) setState({ status: "error", message: userMessage(e) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // A sync cycle that pulled rows changed local data behind React Query's back.
  useEffect(
    () =>
      onSyncCycle((r) => {
        if (!pulledData(r)) return;
        void invalidateDataQueries(queryClient);
      }),
    [queryClient],
  );

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (state.status === "loading") {
    return <AppBootView message="Đang mở dữ liệu…" />;
  }
  if (state.status === "error") {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-bg p-6">
        <AppText weight={700} className="text-err">
          Không mở được dữ liệu
        </AppText>
        <AppText className="text-tx2">{state.message}</AppText>
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          className="rounded-md bg-acc px-4 py-3"
        >
          <AppText weight={700} className="text-acc-tx">
            Thử lại
          </AppText>
        </Pressable>
      </View>
    );
  }
  return (
    <DataServiceContext.Provider value={state.service}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </DataServiceContext.Provider>
  );
}
